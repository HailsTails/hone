import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { Result } from "../../src/domain/result.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import type { PackFailure } from "../packaging/packing/packing-failure.ts";
import type { TarballPackerPort } from "../packaging/packing/tarball-packer-port.ts";
import type { CommandRunPort } from "./command-run-port.ts";
import type { ProofPass } from "./install-proof-failure.ts";
import type { ProofCase, StepExpectation, StepRun } from "./install-proof-plan.ts";
import type { EffectFailure, ListedEntry, ScratchFilesPort } from "./install-proof-ports.ts";
import type { InstallProofReadsPort } from "./install-proof-reads-port.ts";
import { type InstallProofRequest, proveInstall, runInstallProof } from "./run-install-proof.ts";

const ENTRY_URL = "file:///package/delivery/install-proof/install-proof.ts";

const PACKAGE_MANIFEST =
  '{ "packageManager": "pnpm@10.34.9", "dependencies": { "zod": "4.4.3" }, "peerDependencies": { "typescript": ">=4.8.4 <7.0.0" }, "devDependencies": { "typescript-floor": "npm:typescript@4.8.4" } }';

const CONSUMER = "/scratch/audit";

const SECOND_REPO = "/scratch/second";

const TARBALL = "/scratch/package-tarball/hailstails-hone-0.0.0.tgz";

const PROJECTION =
  'import piece0 from "@hailstails/hone/src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/eslint-plugin.js";\n';

const EXPECTING_PASS: ProofCase = {
  consumer: "audit",
  fixture: "audit",
  toolchain: "typescript-floor",
  typeStripping: "disabled",
  actions: [
    {
      kind: "check",
      expectation: { exitCode: 0, output: [{ kind: "exact", text: "verdict: pass" }] },
    },
    {
      kind: "project",
      expectation: { exitCode: 0, output: [{ kind: "exact", text: "verdict: pass" }] },
    },
    { kind: "read", path: "disciplines.eslint.mjs", text: PROJECTION },
  ],
};

const EXPECTING_FAIL: ProofCase = {
  ...EXPECTING_PASS,
  actions: [
    {
      kind: "check",
      expectation: { exitCode: 1, output: [{ kind: "exact", text: "verdict: fail" }] },
    },
  ],
};

const SECOND_CONSUMER: ProofCase = { ...EXPECTING_PASS, consumer: "second", actions: [] };

const INSTALLED_PACKAGE: readonly ListedEntry[] = [
  { path: "src", name: "src", entryKind: "folder" },
  { path: "src/hone.js", name: "hone.js", entryKind: "file" },
];

const EXPECTING_TYPES: ProofCase = {
  consumer: "typed",
  fixture: "team",
  toolchain: "typescript-floor",
  typeStripping: "disabled",
  actions: [
    {
      kind: "typecheck",
      project: "tsconfig.nodenext.json",
      expectation: { exitCode: 0, output: [] },
    },
  ],
};

const EXITED_PASSING: StepRun = { outcome: "exited", exitCode: 0, output: "verdict: pass\n" };

const SCRATCH_FAILURE: { readonly outcome: "failed"; readonly error: EffectFailure } = {
  outcome: "failed",
  error: { kind: "effect-failed", detail: "EBUSY: resource busy" },
};

const createProcessPort = (scriptArguments: readonly string[] = []): ProcessPort => ({
  arguments: scriptArguments,
  writeOut: vi.fn<ProcessPort["writeOut"]>(),
  writeError: vi.fn<ProcessPort["writeError"]>(),
  exitWith: vi.fn<ProcessPort["exitWith"]>(),
});

const createFileTextPort = (): FileTextPort => ({
  read: vi.fn<FileTextPort["read"]>(),
  exists: vi.fn<FileTextPort["exists"]>(),
  write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
});

const createReadsPort = (overrides: Partial<InstallProofReadsPort>): InstallProofReadsPort => ({
  readPackageManifest: vi
    .fn<InstallProofReadsPort["readPackageManifest"]>()
    .mockReturnValue({ outcome: "ok", value: PACKAGE_MANIFEST }),
  readInstallSettings: vi
    .fn<InstallProofReadsPort["readInstallSettings"]>()
    .mockReturnValue({ outcome: "ok", value: "minimumReleaseAge: 4320\n" }),
  readInstalledManifest: vi
    .fn<InstallProofReadsPort["readInstalledManifest"]>()
    .mockReturnValue({ outcome: "ok", value: '{ "name": "zod", "version": "4.4.3" }' }),
  readConsumerFile: vi
    .fn<InstallProofReadsPort["readConsumerFile"]>()
    .mockReturnValue({ outcome: "ok", value: PROJECTION }),
  ...overrides,
});

const createRealPaths = (request: {
  readonly consumer: string;
  readonly installed: string;
}): ScratchFilesPort["realPathOf"] =>
  vi
    .fn<ScratchFilesPort["realPathOf"]>()
    .mockReturnValueOnce({ outcome: "ok", value: request.consumer })
    .mockReturnValue({ outcome: "ok", value: request.installed });

const createTwoConsumersRealPaths = (): ScratchFilesPort["realPathOf"] =>
  vi
    .fn<ScratchFilesPort["realPathOf"]>()
    .mockReturnValueOnce({ outcome: "ok", value: CONSUMER })
    .mockReturnValueOnce({
      outcome: "ok",
      value: "/scratch/audit/node_modules/.pnpm/hone/node_modules/@hailstails/hone",
    })
    .mockReturnValueOnce({ outcome: "ok", value: SECOND_REPO })
    .mockReturnValue({
      outcome: "ok",
      value: "/scratch/second/node_modules/.pnpm/hone/node_modules/@hailstails/hone",
    });

const createScratchPort = (overrides: Partial<ScratchFilesPort>): ScratchFilesPort => ({
  createTemporaryDirectory: vi
    .fn<ScratchFilesPort["createTemporaryDirectory"]>()
    .mockReturnValue({ outcome: "ok", value: "/scratch" }),
  removeTree: vi
    .fn<ScratchFilesPort["removeTree"]>()
    .mockReturnValue({ outcome: "ok", value: null }),
  makeDirectory: vi
    .fn<ScratchFilesPort["makeDirectory"]>()
    .mockReturnValue({ outcome: "ok", value: null }),
  copyTree: vi.fn<ScratchFilesPort["copyTree"]>().mockReturnValue({ outcome: "ok", value: null }),
  listTree: vi
    .fn<ScratchFilesPort["listTree"]>()
    .mockReturnValue({ outcome: "ok", value: INSTALLED_PACKAGE }),
  digestOf: vi
    .fn<ScratchFilesPort["digestOf"]>()
    .mockReturnValue({ outcome: "ok", value: "digest" }),
  realPathOf: createRealPaths({
    consumer: CONSUMER,
    installed: "/scratch/audit/node_modules/.pnpm/hone/node_modules/@hailstails/hone",
  }),
  ...overrides,
});

const createPackerReturning = (tarball: Result<string, PackFailure>): TarballPackerPort => ({
  pack: vi.fn<TarballPackerPort["pack"]>().mockResolvedValue(tarball),
});

const createCommandsReturning = (run: StepRun): CommandRunPort => ({
  run: vi.fn<CommandRunPort["run"]>().mockReturnValue(run),
});

const createProofRequest = (overrides: Partial<InstallProofRequest>): InstallProofRequest => ({
  process: createProcessPort(),
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
  fileText: createFileTextPort(),
  reads: createReadsPort({}),
  scratch: createScratchPort({}),
  commands: createCommandsReturning(EXITED_PASSING),
  packer: createPackerReturning({ outcome: "ok", value: TARBALL }),
  moduleUrl: ENTRY_URL,
  proofCases: [EXPECTING_PASS],
  ...overrides,
});

describe("runInstallProof", () => {
  it("writes a line for each pass and then the pass line, and exits 0", async () => {
    const proofProcess = createProcessPort();

    await runInstallProof(createProofRequest({ process: proofProcess }));
    const exitWithCalls = vi.mocked(proofProcess.exitWith).mock.calls;

    expect(proofProcess.writeOut).toHaveBeenCalledTimes(7);
    expect(proofProcess.writeOut).toHaveBeenCalledWith({
      text: expect.stringMatching(/\bzod 4\.4\.3\b/u),
    });
    expect(proofProcess.writeOut).toHaveBeenLastCalledWith({
      text: expect.stringMatching(/\bpass\b/u),
    });
    expect(exitWithCalls).toEqual([[{ code: 0 }]]);
  });

  it("writes what failed last and exits 1", async () => {
    const proofProcess = createProcessPort();
    const commands = createCommandsReturning({
      outcome: "exited",
      exitCode: 254,
      output: "ERR_PNPM_FETCH_404",
    });

    await runInstallProof(createProofRequest({ process: proofProcess, commands }));
    const exitWithCalls = vi.mocked(proofProcess.exitWith).mock.calls;

    expect(proofProcess.writeOut).toHaveBeenLastCalledWith({
      text: expect.stringMatching(/\baudit\b[\s\S]*\b254\b[\s\S]*\bERR_PNPM_FETCH_404\b/u),
    });
    expect(exitWithCalls).toEqual([[{ code: 1 }]]);
  });
});

describe("proveInstall, finding where pnpm put the package", () => {
  it("measures the package's real path from the consumer's own real path, so a temporary root spelled two ways names one place", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const realPathOf = createRealPaths({
      consumer: "/long-scratch/audit",
      installed: "/long-scratch/audit/node_modules/.pnpm/hone/node_modules/@hailstails/hone",
    });
    const request = createProofRequest({ scratch: createScratchPort({ realPathOf }) });

    await proveInstall({ ...request, reportPass });
    const realPathOfCalls = vi.mocked(realPathOf).mock.calls;

    expect(realPathOfCalls).toEqual([
      [{ path: CONSUMER }],
      [{ path: "/scratch/audit/node_modules/@hailstails/hone" }],
    ]);
    expect(reportPass).toHaveBeenCalledWith({
      kind: "runs-from",
      consumer: "audit",
      location: "node_modules/.pnpm/hone/node_modules/@hailstails/hone",
    });
  });

  it("fails naming both real paths when the package lands outside its consumer, running nothing after it", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const commands = createCommandsReturning(EXITED_PASSING);
    const scratch = createScratchPort({
      realPathOf: createRealPaths({ consumer: CONSUMER, installed: "/scratch/store/hone" }),
    });
    const request = createProofRequest({ commands, scratch });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "run-from-install", consumer: "audit" },
        fault: { kind: "outside-root", path: "/scratch/store/hone", root: CONSUMER },
      },
    });
    expect(reportPass.mock.calls).toEqual([[{ kind: "ships-no-source", consumer: "audit" }]]);
    expect(commands.run).toHaveBeenCalledTimes(1);
  });
});

describe("proveInstall", () => {
  it("succeeds reporting that no source ships, where the package runs from, its dependencies, each command and the file read", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({});

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({ outcome: "ok", value: null });
    expect(reportPass.mock.calls).toEqual([
      [{ kind: "ships-no-source", consumer: "audit" }],
      [
        {
          kind: "runs-from",
          consumer: "audit",
          location: "node_modules/.pnpm/hone/node_modules/@hailstails/hone",
        },
      ],
      [
        {
          kind: "resolves-dependencies",
          consumer: "audit",
          resolved: [{ name: "zod", version: "4.4.3" }],
        },
      ],
      [
        {
          kind: "as-expected",
          step: { kind: "command", consumer: "audit", script: "check" },
          exitCode: 0,
        },
      ],
      [
        {
          kind: "as-expected",
          step: { kind: "command", consumer: "audit", script: "project" },
          exitCode: 0,
        },
      ],
      [
        {
          kind: "reads-as-expected",
          step: {
            kind: "read-consumer-file",
            consumer: "audit",
            path: "disciplines.eslint.mjs",
          },
        },
      ],
    ]);
  });

  it("accepts a dependency pnpm installed beside the package at a newer release inside the published range", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const readInstalledManifest = vi
      .fn<InstallProofReadsPort["readInstalledManifest"]>()
      .mockReturnValue({ outcome: "ok", value: '{ "name": "zod", "version": "4.9.1" }' });
    const request = createProofRequest({ reads: createReadsPort({ readInstalledManifest }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({ outcome: "ok", value: null });
    expect(reportPass).toHaveBeenCalledWith({
      kind: "resolves-dependencies",
      consumer: "audit",
      resolved: [{ name: "zod", version: "4.9.1" }],
    });
  });

  it("fails naming a dependency pnpm installed beside the package outside the published range, running nothing after the install", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const commands = createCommandsReturning(EXITED_PASSING);
    const readInstalledManifest = vi
      .fn<InstallProofReadsPort["readInstalledManifest"]>()
      .mockReturnValue({ outcome: "ok", value: '{ "name": "zod", "version": "5.0.0" }' });
    const request = createProofRequest({
      commands,
      reads: createReadsPort({ readInstalledManifest }),
    });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "resolve-dependencies", consumer: "audit" },
        fault: {
          kind: "dependency-outside-range",
          name: "zod",
          version: "5.0.0",
          folder: "/scratch/audit/node_modules/.pnpm/hone/node_modules/zod",
          range: "^4.4.3",
        },
      },
    });
    expect(commands.run).toHaveBeenCalledTimes(1);
  });

  it("reads the package's manifest and install settings from its root, the dependency installed beside it, and the consumer file a step reads", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const reads = createReadsPort({});
    const request = createProofRequest({ reads });

    await proveInstall({ ...request, reportPass });
    const packageManifest = vi.mocked(reads.readPackageManifest).mock.calls;
    const installSettings = vi.mocked(reads.readInstallSettings).mock.calls;
    const installedManifest = vi.mocked(reads.readInstalledManifest).mock.calls;
    const consumerFile = vi.mocked(reads.readConsumerFile).mock.calls;

    expect({
      packageManifest,
      installSettings,
      installedManifest,
      consumerFile,
    }).toEqual({
      packageManifest: [[{ path: "/package/package.json" }]],
      installSettings: [[{ path: "/package/pnpm-workspace.yaml" }]],
      installedManifest: [
        [{ path: "/scratch/audit/node_modules/.pnpm/hone/node_modules/zod/package.json" }],
      ],
      consumerFile: [[{ path: "/scratch/audit/disciplines.eslint.mjs" }]],
    });
  });

  it("reads each consumer's installed dependency and consumer file from that consumer's own folder when there is more than one consumer", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const reads = createReadsPort({});
    const secondConsumer: ProofCase = {
      ...EXPECTING_PASS,
      consumer: "second",
      actions: [{ kind: "read", path: "disciplines.eslint.mjs", text: PROJECTION }],
    };
    const request = createProofRequest({
      reads,
      scratch: createScratchPort({ realPathOf: createTwoConsumersRealPaths() }),
      proofCases: [EXPECTING_PASS, secondConsumer],
    });

    const outcome = await proveInstall({ ...request, reportPass });
    const packageManifest = vi.mocked(reads.readPackageManifest).mock.calls;
    const installSettings = vi.mocked(reads.readInstallSettings).mock.calls;
    const installedManifest = vi.mocked(reads.readInstalledManifest).mock.calls;
    const consumerFile = vi.mocked(reads.readConsumerFile).mock.calls;

    expect({ outcome, packageManifest, installSettings, installedManifest, consumerFile }).toEqual({
      outcome: { outcome: "ok", value: null },
      packageManifest: [[{ path: "/package/package.json" }]],
      installSettings: [[{ path: "/package/pnpm-workspace.yaml" }]],
      installedManifest: [
        [{ path: "/scratch/audit/node_modules/.pnpm/hone/node_modules/zod/package.json" }],
        [{ path: "/scratch/second/node_modules/.pnpm/hone/node_modules/zod/package.json" }],
      ],
      consumerFile: [
        [{ path: "/scratch/audit/disciplines.eslint.mjs" }],
        [{ path: "/scratch/second/disciplines.eslint.mjs" }],
      ],
    });
  });

  it("fails naming a dependency the package pins that pnpm did not install beside it", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const readInstalledManifest = vi
      .fn<InstallProofReadsPort["readInstalledManifest"]>()
      .mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/scratch/audit/node_modules/.pnpm/hone/node_modules/zod/package.json",
          detail: "ENOENT",
        },
      });
    const request = createProofRequest({ reads: createReadsPort({ readInstalledManifest }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "resolve-dependencies", consumer: "audit" },
        fault: {
          kind: "dependency-not-installed",
          name: "zod",
          folder: "/scratch/audit/node_modules/.pnpm/hone/node_modules/zod",
          cause: { kind: "unconverted", text: "ENOENT" },
        },
      },
    });
  });

  it("packs the package once inside the temporary root, from the package root", async () => {
    const packer = createPackerReturning({ outcome: "ok", value: TARBALL });

    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({
      packer,
      scratch: createScratchPort({ realPathOf: createTwoConsumersRealPaths() }),
      proofCases: [EXPECTING_PASS, SECOND_CONSUMER],
    });

    await proveInstall({ ...request, reportPass });
    const packed = vi.mocked(packer.pack).mock.calls;

    expect(packed).toEqual([[{ packageRoot: "/package", workRoot: "/scratch" }]]);
  });

  it("writes the consumer's manifest pinning this package's pnpm, every peer of its toolchain and the packed tarball, its ignore file, and pnpm settings waiting this repository's release age with type stripping off", async () => {
    const fileText = createFileTextPort();

    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({ fileText });

    await proveInstall({ ...request, reportPass });
    const written = vi.mocked(fileText.write).mock.calls;

    expect(written).toEqual([
      [
        {
          path: "/scratch/audit/package.json",
          text: '{\n  "private": true,\n  "type": "commonjs",\n  "packageManager": "pnpm@10.34.9",\n  "scripts": {\n    "hone:check": "hone check --repo .",\n    "hone:project": "hone project --repo .",\n    "hone:upgrade": "hone upgrade --repo ."\n  },\n  "devDependencies": {\n    "typescript": "4.8.4",\n    "@hailstails/hone": "file:../package-tarball/hailstails-hone-0.0.0.tgz"\n  }\n}\n',
        },
      ],
      [{ path: "/scratch/audit/.gitignore", text: "node_modules/\n" }],
      [
        {
          path: "/scratch/audit/.npmrc",
          text: "minimum-release-age=4320\nnode-options=--no-experimental-strip-types\n",
        },
      ],
    ]);
  });

  it("leaves type stripping on for a consumer that runs its own TypeScript through it", async () => {
    const fileText = createFileTextPort();

    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({
      fileText,
      proofCases: [{ ...EXPECTING_PASS, typeStripping: "enabled" }],
    });

    await proveInstall({ ...request, reportPass });

    const written = vi.mocked(fileText.write).mock.calls[2];

    expect(written).toEqual([
      { path: "/scratch/audit/.npmrc", text: "minimum-release-age=4320\n" },
    ]);
  });

  it("installs the consumer with pnpm, then runs git and both commands through its pnpm scripts, passing check's options after --", async () => {
    const commands = createCommandsReturning(EXITED_PASSING);

    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({ commands });

    await proveInstall({ ...request, reportPass });
    const runs = vi.mocked(commands.run).mock.calls;

    expect(runs).toEqual([
      [
        {
          command: "pnpm",
          arguments: ["install", "--ignore-scripts", "--prefer-offline", "--no-frozen-lockfile"],
          directory: CONSUMER,
        },
      ],
      [{ command: "git", arguments: expect.arrayContaining(["init", "-q"]), directory: CONSUMER }],
      [{ command: "git", arguments: expect.arrayContaining(["add", "-A"]), directory: CONSUMER }],
      [
        {
          command: "git",
          arguments: expect.arrayContaining(["commit", "-q", "-m", "consumer"]),
          directory: CONSUMER,
        },
      ],
      [
        {
          command: "pnpm",
          arguments: ["run", "--silent", "hone:check", "--", "--base-revision", "HEAD"],
          directory: CONSUMER,
        },
      ],
      [{ command: "pnpm", arguments: ["run", "--silent", "hone:project"], directory: CONSUMER }],
    ]);
  });

  it("installs each consumer by itself, in its own folder under the temporary root", async () => {
    const commands = createCommandsReturning(EXITED_PASSING);

    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({
      commands,
      scratch: createScratchPort({ realPathOf: createTwoConsumersRealPaths() }),
      proofCases: [EXPECTING_PASS, SECOND_CONSUMER],
    });

    await proveInstall({ ...request, reportPass });

    expect(commands.run).toHaveBeenNthCalledWith(7, {
      command: "pnpm",
      arguments: ["install", "--ignore-scripts", "--prefer-offline", "--no-frozen-lockfile"],
      directory: "/scratch/second",
    });
  });

  it.each([
    { printed: "read node_modules/@hailstails/hone/ADOPTING.md\n", expected: "ok" },
    {
      printed: "read node_modules/.pnpm/hone/node_modules/@hailstails/hone/ADOPTING.md\n",
      expected: "failed",
    },
  ])(
    "expects the package's own pages through the consumer's node_modules link, not where pnpm put the package, given $printed",
    async ({ printed, expected }) => {
      const reportPass = vi.fn<(pass: ProofPass) => void>();
      const request = createProofRequest({
        commands: createCommandsReturning({
          outcome: "exited",
          exitCode: 0,
          output: printed,
        }),
        proofCases: [
          {
            ...EXPECTING_PASS,
            actions: [
              {
                kind: "check",
                expectation: {
                  exitCode: 0,
                  output: [
                    { kind: "exact", text: "read node_modules/@hailstails/hone/ADOPTING.md" },
                  ],
                },
              },
            ],
          },
        ],
      });

      const outcome = await proveInstall({ ...request, reportPass });

      expect(outcome.outcome).toBe(expected);
    },
  );

  it("copies only the consumer fixture: the package manager installs core", async () => {
    const scratch = createScratchPort({});

    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({ scratch });

    await proveInstall({ ...request, reportPass });
    const copied = vi.mocked(scratch.copyTree).mock.calls;

    expect(copied).toEqual([
      [
        {
          from: "/package/delivery/install-proof/consumer-proof/audit",
          to: CONSUMER,
          disposition: expect.any(Function),
        },
      ],
    ]);
  });

  it("creates its temporary directory under the package's file stem, which holds no path separator", async () => {
    const scratch = createScratchPort({});

    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({ scratch });

    await proveInstall({ ...request, reportPass });
    const created = vi.mocked(scratch.createTemporaryDirectory).mock.calls;

    expect(created).toEqual([[{ prefix: "hailstails-hone-install-proof-" }]]);
  });

  it("lists the installed package under the consumer's node_modules for the source check", async () => {
    const scratch = createScratchPort({});

    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({ scratch });

    await proveInstall({ ...request, reportPass });
    const listed = vi.mocked(scratch.listTree).mock.calls;

    expect(listed).toEqual([[{ path: "/scratch/audit/node_modules/@hailstails/hone" }]]);
  });

  it("passes the source check when the installed package ships declaration files beside its modules", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const listTree = vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
      outcome: "ok",
      value: [
        ...INSTALLED_PACKAGE,
        { path: "api/audit.d.ts", name: "audit.d.ts", entryKind: "file" },
        { path: "api/audit.js", name: "audit.js", entryKind: "file" },
      ],
    });
    const request = createProofRequest({ scratch: createScratchPort({ listTree }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({ outcome: "ok", value: null });
  });

  it("type-checks a consumer project with the consumer's own installed tsc, judging its exit and output like a command", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const commands = createCommandsReturning({ outcome: "exited", exitCode: 0, output: "" });
    const request = createProofRequest({ commands, proofCases: [EXPECTING_TYPES] });

    await proveInstall({ ...request, reportPass });

    expect(commands.run).toHaveBeenLastCalledWith({
      command: "node",
      arguments: ["node_modules/typescript/bin/tsc", "--noEmit", "-p", "tsconfig.nodenext.json"],
      directory: "/scratch/typed",
    });
    expect(reportPass).toHaveBeenLastCalledWith({
      kind: "as-expected",
      step: { kind: "typecheck", consumer: "typed", project: "tsconfig.nodenext.json" },
      exitCode: 0,
    });
  });

  it("runs a workspace package's own lint script from the package folder, judging its exit and output like a command", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const commands = createCommandsReturning(EXITED_PASSING);
    const lintCase: ProofCase = {
      ...EXPECTING_PASS,
      actions: [
        {
          kind: "lint",
          directory: "packages/web",
          expectation: { exitCode: 0, output: [{ kind: "exact", text: "verdict: pass" }] },
        },
      ],
    };
    const request = createProofRequest({ commands, proofCases: [lintCase] });

    await proveInstall({ ...request, reportPass });

    expect(commands.run).toHaveBeenLastCalledWith({
      command: "pnpm",
      arguments: ["run", "--silent", "lint"],
      directory: "/scratch/audit/packages/web",
    });
    expect(reportPass).toHaveBeenLastCalledWith({
      kind: "as-expected",
      step: { kind: "lint", consumer: "audit", directory: "packages/web" },
      exitCode: 0,
    });
  });

  it("runs a consumer's own script with node from the consumer repo, judging its exit and output like a command", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const commands = createCommandsReturning({ outcome: "exited", exitCode: 0, output: "" });
    const scriptCase: ProofCase = {
      ...EXPECTING_TYPES,
      actions: [
        { kind: "run", script: "tools/proof.ts", expectation: { exitCode: 0, output: [] } },
      ],
    };
    const request = createProofRequest({ commands, proofCases: [scriptCase] });

    await proveInstall({ ...request, reportPass });

    expect(commands.run).toHaveBeenLastCalledWith({
      command: "node",
      arguments: ["tools/proof.ts"],
      directory: "/scratch/typed",
    });
    expect(reportPass).toHaveBeenLastCalledWith({
      kind: "as-expected",
      step: { kind: "run-script", consumer: "typed", script: "tools/proof.ts" },
      exitCode: 0,
    });
  });

  it("judges a consumer script's report with the platform's carriage returns read as plain line feeds", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const scriptCase: ProofCase = {
      ...EXPECTING_TYPES,
      actions: [
        {
          kind: "run",
          script: "tools/proof.ts",
          expectation: { exitCode: 0, output: [{ kind: "exact", text: "proved" }] },
        },
      ],
    };
    const request = createProofRequest({
      commands: createCommandsReturning({ outcome: "exited", exitCode: 0, output: "proved\r\n" }),
      proofCases: [scriptCase],
    });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({ outcome: "ok", value: null });
  });

  it("judges the compiler's report with the platform's carriage returns read as plain line feeds", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const typedCase: ProofCase = {
      ...EXPECTING_TYPES,
      actions: [
        {
          kind: "typecheck",
          project: "tsconfig.wrong.json",
          expectation: {
            exitCode: 0,
            output: [
              { kind: "exact", text: "src/team.mts: reported" },
              { kind: "exact", text: "  detail" },
            ],
          },
        },
      ],
    };
    const request = createProofRequest({
      commands: createCommandsReturning({
        outcome: "exited",
        exitCode: 0,
        output: "src/team.mts: reported\r\n  detail\r\n",
      }),
      proofCases: [typedCase],
    });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({ outcome: "ok", value: null });
  });

  it("fails counting the sources and modules when the installed package holds a .ts file", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const listTree = vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
      outcome: "ok",
      value: [
        ...INSTALLED_PACKAGE,
        { path: "core/check/run-check.ts", name: "run-check.ts", entryKind: "file" },
        { path: "core/check/checked.ts", name: "checked.ts", entryKind: "file" },
      ],
    });
    const request = createProofRequest({ scratch: createScratchPort({ listTree }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "ship-no-source", consumer: "audit" },
        fault: {
          kind: "shipped-files-unexpected",
          sources: 2,
          modules: 1,
          folder: "/scratch/audit/node_modules/@hailstails/hone",
        },
      },
    });
    expect(reportPass.mock.calls).toEqual([]);
  });

  it("fails counting the sources and modules when the installed package holds no .js module", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const listTree = vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
      outcome: "ok",
      value: [{ path: "core/check/run-check.d.ts", name: "run-check.d.ts", entryKind: "file" }],
    });
    const request = createProofRequest({ scratch: createScratchPort({ listTree }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "ship-no-source", consumer: "audit" },
        fault: {
          kind: "shipped-files-unexpected",
          sources: 0,
          modules: 0,
          folder: "/scratch/audit/node_modules/@hailstails/hone",
        },
      },
    });
    expect(reportPass.mock.calls).toEqual([]);
  });

  it("fails holding both texts when the projection differs from the expected text", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const expected = 'import piece0 from "./node_modules/@hailstails/hone/x.js";\n';
    const readCase: ProofCase = {
      ...EXPECTING_PASS,
      actions: [{ kind: "read", path: "disciplines.eslint.mjs", text: expected }],
    };
    const request = createProofRequest({ proofCases: [readCase] });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "read-consumer-file", consumer: "audit", path: "disciplines.eslint.mjs" },
        fault: { kind: "reads-otherwise", expected, actual: PROJECTION },
      },
    });
  });

  it("fails when the built package prints a report whose finding line differs, though its exit and verdict match", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const altered =
      "findings (1)\nCD-23#export-test-sibling audit src/kept.ts:1:1 missing co-located *.test.ts(x) sibling\nverdict: fail\n";
    const expectation: StepExpectation = {
      exitCode: 1,
      output: [
        { kind: "exact", text: "findings (1)" },
        {
          kind: "exact",
          text: "CD-23#export-test-sibling audit src/kept.ts:1:0 missing co-located *.test.ts(x) sibling",
        },
        { kind: "exact", text: "verdict: fail" },
      ],
    };
    const run = vi
      .fn<CommandRunPort["run"]>()
      .mockReturnValueOnce(EXITED_PASSING)
      .mockReturnValueOnce(EXITED_PASSING)
      .mockReturnValueOnce(EXITED_PASSING)
      .mockReturnValueOnce(EXITED_PASSING)
      .mockReturnValue({ outcome: "exited", exitCode: 1, output: altered });
    const checkCase: ProofCase = { ...EXPECTING_PASS, actions: [{ kind: "check", expectation }] };
    const request = createProofRequest({ commands: { run }, proofCases: [checkCase] });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "command", consumer: "audit", script: "check" },
        fault: {
          kind: "not-as-expected",
          expectation,
          run: { outcome: "exited", exitCode: 1, output: altered },
        },
      },
    });
    expect(reportPass).toHaveBeenCalledTimes(3);
  });

  it("fails when a step's exit code does not meet its expectation", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({ proofCases: [EXPECTING_FAIL] });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "command", consumer: "audit", script: "check" },
        fault: {
          kind: "not-as-expected",
          expectation: { exitCode: 1, output: [{ kind: "exact", text: "verdict: fail" }] },
          run: EXITED_PASSING,
        },
      },
    });
    expect(reportPass).toHaveBeenCalledTimes(3);
  });

  it("fails naming each page the report links that the installed package does not hold", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValue("absent");
    const commands = createCommandsReturning({
      outcome: "exited",
      exitCode: 0,
      output:
        "kept: Kept. Read node_modules/@hailstails/hone/rules/typescript/symptoms.md#kept (node_modules/@hailstails/hone/rules/typescript/recipes/gone.md#kept, node_modules/@hailstails/hone/rules/typescript/recipes/lost.md#kept)\n",
    });
    const checkCase: ProofCase = {
      ...EXPECTING_PASS,
      actions: [
        {
          kind: "check",
          expectation: {
            exitCode: 0,
            output: [
              {
                kind: "prose",
                pattern: /^kept: .+\/recipes\/gone\.md#kept, .+\/recipes\/lost\.md#kept\)$/u,
              },
            ],
          },
        },
      ],
    };
    const fileText = { ...createFileTextPort(), exists };
    const request = createProofRequest({ fileText, commands, proofCases: [checkCase] });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(exists.mock.calls).toEqual([
      [{ path: "/scratch/audit/node_modules/@hailstails/hone/rules/typescript/symptoms.md" }],
      [{ path: "/scratch/audit/node_modules/@hailstails/hone/rules/typescript/recipes/gone.md" }],
      [{ path: "/scratch/audit/node_modules/@hailstails/hone/rules/typescript/recipes/lost.md" }],
    ]);
    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "command", consumer: "audit", script: "check" },
        fault: {
          kind: "pages-missing",
          pages: [
            "node_modules/@hailstails/hone/rules/typescript/recipes/gone.md",
            "node_modules/@hailstails/hone/rules/typescript/recipes/lost.md",
          ],
        },
      },
    });
  });

  it("removes the temporary consumer root when a step fails", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const scratch = createScratchPort({});
    const request = createProofRequest({ scratch, proofCases: [EXPECTING_FAIL] });

    await proveInstall({ ...request, reportPass });
    const removeTreeCalls = vi.mocked(scratch.removeTree).mock.calls;

    expect(removeTreeCalls).toEqual([[{ path: "/scratch" }]]);
  });

  it("fails with pnpm's exit code and output when the consumer install fails, running nothing after it", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const commands = createCommandsReturning({
      outcome: "exited",
      exitCode: 1,
      output: "ERR_PNPM_FETCH_404",
    });
    const request = createProofRequest({ commands });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "install-tarball", consumer: "audit" },
        fault: { kind: "exited-nonzero", exitCode: 1, output: "ERR_PNPM_FETCH_404" },
      },
    });
    expect(commands.run).toHaveBeenCalledTimes(1);
    expect(reportPass.mock.calls).toEqual([]);
  });

  it("fails with the packer's failure, running no consumer and removing the temporary root", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const scratch = createScratchPort({});
    const commands = createCommandsReturning(EXITED_PASSING);
    const packer = createPackerReturning({
      outcome: "failed",
      error: {
        kind: "build-failed",
        failure: { kind: "bundle-failed", detail: "Could not resolve" },
      },
    });
    const request = createProofRequest({ scratch, commands, packer });

    const outcome = await proveInstall({ ...request, reportPass });
    const runCalls = vi.mocked(commands.run).mock.calls;
    const removeTreeCalls = vi.mocked(scratch.removeTree).mock.calls;

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "pack-failed",
        failure: {
          kind: "build-failed",
          failure: { kind: "bundle-failed", detail: "Could not resolve" },
        },
      },
    });
    expect(runCalls).toEqual([]);
    expect(removeTreeCalls).toEqual([[{ path: "/scratch" }]]);
  });

  it("fails when the temporary consumer root cannot be removed after the steps pass", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const removeTree = vi.fn<ScratchFilesPort["removeTree"]>().mockReturnValue(SCRATCH_FAILURE);
    const request = createProofRequest({ scratch: createScratchPort({ removeTree }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "remove-temporary-root" },
        fault: { kind: "unconverted", text: "EBUSY: resource busy" },
      },
    });
  });

  it("fails creating nothing further when the temporary consumer root cannot be created", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const commands = createCommandsReturning(EXITED_PASSING);
    const createTemporaryDirectory = vi
      .fn<ScratchFilesPort["createTemporaryDirectory"]>()
      .mockReturnValue(SCRATCH_FAILURE);
    const request = createProofRequest({
      commands,
      scratch: createScratchPort({ createTemporaryDirectory }),
    });

    const outcome = await proveInstall({ ...request, reportPass });
    const runCalls = vi.mocked(commands.run).mock.calls;

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "create-temporary-root" },
        fault: { kind: "unconverted", text: "EBUSY: resource busy" },
      },
    });
    expect(runCalls).toEqual([]);
  });

  it("fails at locating the package root from a module URL that is not a file", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const request = createProofRequest({ moduleUrl: "https://example.com/install-proof.ts" });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "locate-package-root" },
        fault: { kind: "unconverted", text: "the text is not a file: URL" },
      },
    });
  });
});

const GIVEN_TARBALL = "/artefacts/hailstails-hone-1.0.0.tgz";

const COPIED_TARBALL = "/scratch/given-tarball/hailstails-hone.tgz";

describe("proveInstall, given a tarball to prove", () => {
  it("copies the given tarball into the temporary root and installs that copy, packing nothing", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const packer = createPackerReturning({ outcome: "ok", value: TARBALL });
    const scratch = createScratchPort({});
    const fileText = createFileTextPort();
    const proofProcess = createProcessPort(["--tarball", GIVEN_TARBALL]);
    const request = createProofRequest({ process: proofProcess, packer, scratch, fileText });

    const outcome = await proveInstall({ ...request, reportPass });
    const packed = vi.mocked(packer.pack).mock.calls;
    const copied = vi.mocked(scratch.copyTree).mock.calls[0];
    const manifest = vi.mocked(fileText.write).mock.calls[0];

    expect({ outcome, packed, copied, manifest }).toEqual({
      outcome: { outcome: "ok", value: null },
      packed: [],
      copied: [{ from: GIVEN_TARBALL, to: COPIED_TARBALL, disposition: expect.any(Function) }],
      manifest: [
        {
          path: "/scratch/audit/package.json",
          text: '{\n  "private": true,\n  "type": "commonjs",\n  "packageManager": "pnpm@10.34.9",\n  "scripts": {\n    "hone:check": "hone check --repo .",\n    "hone:project": "hone project --repo .",\n    "hone:upgrade": "hone upgrade --repo ."\n  },\n  "devDependencies": {\n    "typescript": "4.8.4",\n    "@hailstails/hone": "file:../given-tarball/hailstails-hone.tgz"\n  }\n}\n',
        },
      ],
    });
  });

  it("resolves a relative tarball path against the working directory", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const scratch = createScratchPort({});
    const proofProcess = createProcessPort(["--tarball", "artefacts/hailstails-hone-1.0.0.tgz"]);
    const request = createProofRequest({ process: proofProcess, scratch });

    await proveInstall({ ...request, reportPass });
    const copyTreeFirstCall = vi.mocked(scratch.copyTree).mock.calls[0];

    expect(copyTreeFirstCall).toEqual([
      { from: GIVEN_TARBALL, to: COPIED_TARBALL, disposition: expect.any(Function) },
    ]);
  });
});

describe("proveInstall, failing to take the given tarball", () => {
  it("fails naming a relative tarball path it cannot resolve when the working directory is unusable, creating nothing", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const scratch = createScratchPort({});
    const request = createProofRequest({
      process: createProcessPort(["--tarball", "artefacts/hailstails-hone-1.0.0.tgz"]),
      scratch,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "unusable" }),
    });

    const outcome = await proveInstall({ ...request, reportPass });
    const createTemporaryDirectoryCalls = vi.mocked(scratch.createTemporaryDirectory).mock.calls;

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "resolve-tarball", given: "artefacts/hailstails-hone-1.0.0.tgz" },
        fault: { kind: "working-directory-unusable" },
      },
    });
    expect(createTemporaryDirectoryCalls).toEqual([]);
  });

  it("fails naming the copy that failed, running no consumer and removing the temporary root", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const commands = createCommandsReturning(EXITED_PASSING);
    const scratch = createScratchPort({
      copyTree: vi.fn<ScratchFilesPort["copyTree"]>().mockReturnValue(SCRATCH_FAILURE),
    });
    const proofProcess = createProcessPort(["--tarball", GIVEN_TARBALL]);
    const request = createProofRequest({ process: proofProcess, commands, scratch });

    const outcome = await proveInstall({ ...request, reportPass });
    const runCalls = vi.mocked(commands.run).mock.calls;
    const removeTreeCalls = vi.mocked(scratch.removeTree).mock.calls;

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "copy-tarball", given: GIVEN_TARBALL },
        fault: { kind: "unconverted", text: "EBUSY: resource busy" },
      },
    });
    expect(runCalls).toEqual([]);
    expect(removeTreeCalls).toEqual([[{ path: "/scratch" }]]);
  });
});

describe("proveInstall, taking its arguments", () => {
  it.each([
    { given: ["--tarball"] },
    { given: ["--tarball", GIVEN_TARBALL, "--tarball", GIVEN_TARBALL] },
    { given: ["--pack"] },
  ])(
    "fails naming the arguments it was given and the option it takes, creating nothing, given $given",
    async ({ given }) => {
      const reportPass = vi.fn<(pass: ProofPass) => void>();
      const scratch = createScratchPort({});
      const request = createProofRequest({ process: createProcessPort(given), scratch });

      const outcome = await proveInstall({ ...request, reportPass });
      const createTemporaryDirectoryCalls = vi.mocked(scratch.createTemporaryDirectory).mock.calls;

      expect(outcome).toEqual({
        outcome: "failed",
        error: {
          kind: "step-failed",
          step: { kind: "read-arguments", given },
          fault: { kind: "arguments-unrecognised", option: "--tarball" },
        },
      });
      expect(createTemporaryDirectoryCalls).toEqual([]);
    },
  );
});

const TWO_DEPENDENCY_MANIFEST =
  '{ "packageManager": "pnpm@10.34.9", "dependencies": { "zod": "4.4.3", "yaml": "2.8.0" }, "peerDependencies": { "typescript": ">=4.8.4 <7.0.0" }, "devDependencies": { "typescript-floor": "npm:typescript@4.8.4" } }';

describe("proveInstall, naming the step that failed and what it found", () => {
  it("fails naming why a command never started, running nothing after it", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const cause = { kind: "directory-not-absolute", directory: "scratch/audit" } as const;
    const commands = createCommandsReturning({ outcome: "not-exited", cause });
    const request = createProofRequest({ commands });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "install-tarball", consumer: "audit" },
        fault: { kind: "did-not-exit", cause },
      },
    });
    expect(commands.run).toHaveBeenCalledTimes(1);
  });

  it("fails naming the git command that failed, with its exit code and output", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const run = vi
      .fn<CommandRunPort["run"]>()
      .mockReturnValueOnce(EXITED_PASSING)
      .mockReturnValue({ outcome: "exited", exitCode: 128, output: "fatal: not empty" });
    const request = createProofRequest({ commands: { run } });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "git", consumer: "audit", arguments: ["init", "-q"] },
        fault: { kind: "exited-nonzero", exitCode: 128, output: "fatal: not empty" },
      },
    });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("fails naming the consumer it could not write a file into, installing nothing", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const commands = createCommandsReturning(EXITED_PASSING);
    const write = vi.fn<FileTextPort["write"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unwritable", path: "/scratch/audit/package.json", detail: "EACCES" },
    });
    const request = createProofRequest({ commands, fileText: { ...createFileTextPort(), write } });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "prepare-consumer", repo: "/scratch/audit" },
        fault: { kind: "unconverted", text: "EACCES" },
      },
    });
    expect(commands.run).toHaveBeenCalledTimes(0);
  });

  it("fails naming the tarball's path and the consumer it shares no root with", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const posix = createPathPort({ flavour: "posix", workingDirectory: () => "/" });
    const relative = vi.fn<typeof posix.relative>().mockReturnValue({ relation: "different-root" });
    const request = createProofRequest({ path: { ...posix, relative } });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "locate-tarball", consumer: "audit" },
        fault: { kind: "no-shared-root", path: TARBALL, root: CONSUMER },
      },
    });
  });

  it("fails naming package.json when it cannot be read", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const readPackageManifest = vi
      .fn<InstallProofReadsPort["readPackageManifest"]>()
      .mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: "/package/package.json", detail: "ENOENT" },
      });
    const request = createProofRequest({ reads: createReadsPort({ readPackageManifest }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "read-file", file: "package.json" },
        fault: { kind: "unconverted", text: "ENOENT" },
      },
    });
  });

  it("fails naming pnpm-workspace.yaml when it cannot be read", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const readInstallSettings = vi
      .fn<InstallProofReadsPort["readInstallSettings"]>()
      .mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: "/package/pnpm-workspace.yaml", detail: "ENOENT" },
      });
    const request = createProofRequest({ reads: createReadsPort({ readInstallSettings }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "read-file", file: "pnpm-workspace.yaml" },
        fault: { kind: "unconverted", text: "ENOENT" },
      },
    });
  });

  it("fails naming the install settings file when it sets no release age", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const readInstallSettings = vi
      .fn<InstallProofReadsPort["readInstallSettings"]>()
      .mockReturnValue({ outcome: "ok", value: "packages: []\n" });
    const request = createProofRequest({ reads: createReadsPort({ readInstallSettings }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "settings-in", file: "pnpm-workspace.yaml" },
        fault: {
          kind: "manifest-invalid",
          fault: { kind: "release-age-unset", key: "minimumReleaseAge" },
        },
      },
    });
  });

  it("fails naming the package manifest when it pins no package manager", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const readPackageManifest = vi
      .fn<InstallProofReadsPort["readPackageManifest"]>()
      .mockReturnValue({ outcome: "ok", value: '{ "dependencies": {} }' });
    const request = createProofRequest({ reads: createReadsPort({ readPackageManifest }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "settings-in", file: "package.json" },
        fault: {
          kind: "manifest-invalid",
          fault: { kind: "package-manager-unpinned", key: "packageManager" },
        },
      },
    });
  });

  it("reads every dependency the package pins and names each in the pass line", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const readPackageManifest = vi
      .fn<InstallProofReadsPort["readPackageManifest"]>()
      .mockReturnValue({ outcome: "ok", value: TWO_DEPENDENCY_MANIFEST });
    const readInstalledManifest = vi
      .fn<InstallProofReadsPort["readInstalledManifest"]>()
      .mockReturnValueOnce({ outcome: "ok", value: '{ "name": "zod", "version": "4.4.3" }' })
      .mockReturnValue({ outcome: "ok", value: '{ "name": "yaml", "version": "2.9.0" }' });
    const request = createProofRequest({
      reads: createReadsPort({ readPackageManifest, readInstalledManifest }),
    });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({ outcome: "ok", value: null });
    expect(readInstalledManifest.mock.calls).toEqual([
      [{ path: "/scratch/audit/node_modules/.pnpm/hone/node_modules/zod/package.json" }],
      [{ path: "/scratch/audit/node_modules/.pnpm/hone/node_modules/yaml/package.json" }],
    ]);
    expect(reportPass).toHaveBeenCalledWith({
      kind: "resolves-dependencies",
      consumer: "audit",
      resolved: [
        { name: "zod", version: "4.4.3" },
        { name: "yaml", version: "2.9.0" },
      ],
    });
  });

  it("fails naming the second dependency when only it is outside its range", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const readPackageManifest = vi
      .fn<InstallProofReadsPort["readPackageManifest"]>()
      .mockReturnValue({ outcome: "ok", value: TWO_DEPENDENCY_MANIFEST });
    const readInstalledManifest = vi
      .fn<InstallProofReadsPort["readInstalledManifest"]>()
      .mockReturnValueOnce({ outcome: "ok", value: '{ "name": "zod", "version": "4.4.3" }' })
      .mockReturnValue({ outcome: "ok", value: '{ "name": "yaml", "version": "3.0.0" }' });
    const request = createProofRequest({
      reads: createReadsPort({ readPackageManifest, readInstalledManifest }),
    });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "resolve-dependencies", consumer: "audit" },
        fault: {
          kind: "dependency-outside-range",
          name: "yaml",
          version: "3.0.0",
          folder: "/scratch/audit/node_modules/.pnpm/hone/node_modules/yaml",
          range: "^2.8.0",
        },
      },
    });
  });

  it("fails naming a dependency whose published range is no caret range", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const readPackageManifest = vi
      .fn<InstallProofReadsPort["readPackageManifest"]>()
      .mockReturnValue({
        outcome: "ok",
        value:
          '{ "packageManager": "pnpm@10.34.9", "dependencies": { "zod": "4.4" }, "peerDependencies": { "typescript": ">=4.8.4 <7.0.0" }, "devDependencies": { "typescript-floor": "npm:typescript@4.8.4" } }',
      });
    const request = createProofRequest({ reads: createReadsPort({ readPackageManifest }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "resolve-dependencies", consumer: "audit" },
        fault: { kind: "range-not-caret", name: "zod", range: "^4.4" },
      },
    });
  });

  it("fails naming an installed dependency whose manifest names no version, and why", async () => {
    const reportPass = vi.fn<(pass: ProofPass) => void>();
    const readInstalledManifest = vi
      .fn<InstallProofReadsPort["readInstalledManifest"]>()
      .mockReturnValue({ outcome: "ok", value: '{ "name": "zod" }' });
    const request = createProofRequest({ reads: createReadsPort({ readInstalledManifest }) });

    const outcome = await proveInstall({ ...request, reportPass });

    expect(outcome).toEqual({
      outcome: "failed",
      error: {
        kind: "step-failed",
        step: { kind: "resolve-dependencies", consumer: "audit" },
        fault: {
          kind: "dependency-manifest-invalid",
          name: "zod",
          folder: "/scratch/audit/node_modules/.pnpm/hone/node_modules/zod",
          fault: { kind: "version-unnamed", key: "version" },
        },
      },
    });
  });
});
