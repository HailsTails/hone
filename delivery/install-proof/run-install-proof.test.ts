import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { Result } from "../../src/domain/result.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import type { TarballPackerPort } from "../packaging/packing/tarball-packer-port.ts";
import type { CommandRunPort } from "./command-run-port.ts";
import type { ProofCase, StepRun } from "./install-proof-plan.ts";
import type { EffectFailure, ListedEntry, ScratchFilesPort } from "./install-proof-ports.ts";
import type { InstallProofReadsPort } from "./install-proof-reads-port.ts";
import { type InstallProofRequest, runInstallProof } from "./run-install-proof.ts";

const ENTRY_URL = "file:///package/delivery/install-proof/install-proof.ts";

const PACKAGE_MANIFEST =
  '{ "packageManager": "pnpm@10.34.9", "dependencies": { "zod": "4.4.3" }, "peerDependencies": { "typescript": ">=4.8.4 <7.0.0" }, "devDependencies": { "typescript-floor": "npm:typescript@4.8.4" } }';

const CONSUMER = "/scratch/audit";

const SECOND_REPO = "/scratch/second";

const STORED_PACKAGE = "/node_modules/.pnpm/hone/node_modules/@hailstails/hone";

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

const processPort = (scriptArguments: readonly string[] = []): ProcessPort => ({
  arguments: scriptArguments,
  writeOut: vi.fn<ProcessPort["writeOut"]>(),
  writeError: vi.fn<ProcessPort["writeError"]>(),
  exitWith: vi.fn<ProcessPort["exitWith"]>(),
});

const fileTextPort = (): FileTextPort => ({
  read: vi.fn<FileTextPort["read"]>(),
  exists: vi.fn<FileTextPort["exists"]>(),
  write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
});

const readsPort = (overrides: Partial<InstallProofReadsPort>): InstallProofReadsPort => ({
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

const realPathsOf = (request: {
  readonly consumer: string;
  readonly installed: string;
}): ScratchFilesPort["realPathOf"] =>
  vi
    .fn<ScratchFilesPort["realPathOf"]>()
    .mockReturnValueOnce({ outcome: "ok", value: request.consumer })
    .mockReturnValue({ outcome: "ok", value: request.installed });

const realPathsOfTwoConsumers = (): ScratchFilesPort["realPathOf"] =>
  vi
    .fn<ScratchFilesPort["realPathOf"]>()
    .mockReturnValueOnce({ outcome: "ok", value: CONSUMER })
    .mockReturnValueOnce({ outcome: "ok", value: `${CONSUMER}${STORED_PACKAGE}` })
    .mockReturnValueOnce({ outcome: "ok", value: SECOND_REPO })
    .mockReturnValue({ outcome: "ok", value: `${SECOND_REPO}${STORED_PACKAGE}` });

const scratchPort = (overrides: Partial<ScratchFilesPort>): ScratchFilesPort => ({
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
  realPathOf: realPathsOf({ consumer: CONSUMER, installed: `${CONSUMER}${STORED_PACKAGE}` }),
  ...overrides,
});

const packerReturning = (tarball: Result<string, string>): TarballPackerPort => ({
  pack: vi.fn<TarballPackerPort["pack"]>().mockResolvedValue(tarball),
});

const commandsReturning = (run: StepRun): CommandRunPort => ({
  run: vi.fn<CommandRunPort["run"]>().mockReturnValue(run),
});

const proofRequest = (overrides: Partial<InstallProofRequest>): InstallProofRequest => ({
  process: processPort(),
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
  fileText: fileTextPort(),
  reads: readsPort({}),
  scratch: scratchPort({}),
  commands: commandsReturning(EXITED_PASSING),
  packer: packerReturning({ outcome: "ok", value: TARBALL }),
  moduleUrl: ENTRY_URL,
  proofCases: [EXPECTING_PASS],
  ...overrides,
});

const reportOf = (request: { readonly process: ProcessPort }) => ({
  writes: vi.mocked(request.process.writeOut).mock.calls,
  exits: vi.mocked(request.process.exitWith).mock.calls,
});

describe("runInstallProof, finding where pnpm put the package", () => {
  it("measures the package's real path from the consumer's own real path, so a temporary root spelled two ways names one place", async () => {
    const proofProcess = processPort();
    const realPathOf = realPathsOf({
      consumer: "/long-scratch/audit",
      installed: "/long-scratch/audit/node_modules/.pnpm/hone/node_modules/@hailstails/hone",
    });

    await runInstallProof(
      proofRequest({ process: proofProcess, scratch: scratchPort({ realPathOf }) }),
    );

    const report = reportOf({ process: proofProcess });

    const asked = vi.mocked(realPathOf).mock.calls;

    expect({
      asked,
      located: report.writes[1],
    }).toEqual({
      asked: [[{ path: CONSUMER }], [{ path: "/scratch/audit/node_modules/@hailstails/hone" }]],
      located: [
        {
          text: "ok: audit runs the package from node_modules/.pnpm/hone/node_modules/@hailstails/hone\n",
        },
      ],
    });
  });

  it("exits 1 naming both real paths when the package lands outside its consumer, running nothing after it", async () => {
    const proofProcess = processPort();
    const commands = commandsReturning(EXITED_PASSING);

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        commands,
        scratch: scratchPort({
          realPathOf: realPathsOf({ consumer: CONSUMER, installed: "/scratch/store/hone" }),
        }),
      }),
    );

    const runs = vi.mocked(commands.run).mock.calls.length;

    const report = reportOf({ process: proofProcess });

    expect({
      report,
      runs,
    }).toEqual({
      report: {
        writes: [
          [{ text: "ok: audit installed package holds no TypeScript source to strip\n" }],
          [
            {
              text: "FAIL: audit runs the package from where pnpm put it: /scratch/store/hone lies outside /scratch/audit\n",
            },
          ],
        ],
        exits: [[{ code: 1 }]],
      },
      runs: 1,
    });
  });
});

describe("runInstallProof", () => {
  it("exits 0 printing that the installed package holds no TypeScript source, each command's ok line, the projection's package import and the pass line", async () => {
    const proofProcess = processPort();

    await runInstallProof(proofRequest({ process: proofProcess }));

    const report = reportOf({ process: proofProcess });

    expect(report).toEqual({
      writes: [
        [{ text: "ok: audit installed package holds no TypeScript source to strip\n" }],
        [
          {
            text: "ok: audit runs the package from node_modules/.pnpm/hone/node_modules/@hailstails/hone\n",
          },
        ],
        [
          {
            text: "ok: audit resolves zod 4.4.3 beside the package, within each published range, where pnpm installed it\n",
          },
        ],
        [{ text: "ok: audit check -> exit 0, output exactly as expected\n" }],
        [{ text: "ok: audit project -> exit 0, output exactly as expected\n" }],
        [{ text: "ok: audit disciplines.eslint.mjs reads exactly as expected\n" }],
        [{ text: "install proof: pass\n" }],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("accepts a dependency pnpm installed beside the package at a newer release inside the published range", async () => {
    const proofProcess = processPort();

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        reads: readsPort({
          readInstalledManifest: vi
            .fn<InstallProofReadsPort["readInstalledManifest"]>()
            .mockReturnValue({ outcome: "ok", value: '{ "name": "zod", "version": "4.9.1" }' }),
        }),
      }),
    );

    const report = reportOf({ process: proofProcess });

    expect(report).toEqual({
      writes: [
        [{ text: "ok: audit installed package holds no TypeScript source to strip\n" }],
        [
          {
            text: "ok: audit runs the package from node_modules/.pnpm/hone/node_modules/@hailstails/hone\n",
          },
        ],
        [
          {
            text: "ok: audit resolves zod 4.9.1 beside the package, within each published range, where pnpm installed it\n",
          },
        ],
        [{ text: "ok: audit check -> exit 0, output exactly as expected\n" }],
        [{ text: "ok: audit project -> exit 0, output exactly as expected\n" }],
        [{ text: "ok: audit disciplines.eslint.mjs reads exactly as expected\n" }],
        [{ text: "install proof: pass\n" }],
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("exits 1 naming a dependency pnpm installed beside the package outside the published range, running nothing after the install", async () => {
    const proofProcess = processPort();
    const commands = commandsReturning(EXITED_PASSING);

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        commands,
        reads: readsPort({
          readInstalledManifest: vi
            .fn<InstallProofReadsPort["readInstalledManifest"]>()
            .mockReturnValue({ outcome: "ok", value: '{ "name": "zod", "version": "5.0.0" }' }),
        }),
      }),
    );

    expect(proofProcess.writeOut).toHaveBeenLastCalledWith({
      text: "FAIL: audit resolves each dependency beside the package: zod is 5.0.0 at /scratch/audit/node_modules/.pnpm/hone/node_modules/zod, outside the published ^4.4.3\n",
    });
    expect(commands.run).toHaveBeenCalledTimes(1);
  });

  it("reads the package's manifest and install settings from its root, the dependency installed beside it, and the consumer file a step reads", async () => {
    const reads = readsPort({});

    await runInstallProof(proofRequest({ reads }));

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
    const reads = readsPort({});
    const proofProcess = processPort();
    const secondConsumer: ProofCase = {
      ...EXPECTING_PASS,
      consumer: "second",
      actions: [{ kind: "read", path: "disciplines.eslint.mjs", text: PROJECTION }],
    };

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        reads,
        scratch: scratchPort({ realPathOf: realPathsOfTwoConsumers() }),
        proofCases: [EXPECTING_PASS, secondConsumer],
      }),
    );

    const exits = vi.mocked(proofProcess.exitWith).mock.calls;
    const packageManifest = vi.mocked(reads.readPackageManifest).mock.calls;
    const installSettings = vi.mocked(reads.readInstallSettings).mock.calls;
    const installedManifest = vi.mocked(reads.readInstalledManifest).mock.calls;
    const consumerFile = vi.mocked(reads.readConsumerFile).mock.calls;

    expect({ exits, packageManifest, installSettings, installedManifest, consumerFile }).toEqual({
      exits: [[{ code: 0 }]],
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

  it("exits 1 naming a dependency the package pins that pnpm did not install beside it", async () => {
    const proofProcess = processPort();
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

    await runInstallProof(
      proofRequest({ process: proofProcess, reads: readsPort({ readInstalledManifest }) }),
    );

    expect(proofProcess.writeOut).toHaveBeenLastCalledWith({
      text: "FAIL: audit resolves each dependency beside the package: zod is not installed at /scratch/audit/node_modules/.pnpm/hone/node_modules/zod: ENOENT\n",
    });
  });

  it("packs the package once inside the temporary root, from the package root", async () => {
    const packer = packerReturning({ outcome: "ok", value: TARBALL });

    await runInstallProof(
      proofRequest({
        packer,
        scratch: scratchPort({ realPathOf: realPathsOfTwoConsumers() }),
        proofCases: [EXPECTING_PASS, SECOND_CONSUMER],
      }),
    );

    const packed = vi.mocked(packer.pack).mock.calls;

    expect(packed).toEqual([[{ packageRoot: "/package", workRoot: "/scratch" }]]);
  });

  it("writes the consumer's manifest pinning this package's pnpm, every peer of its toolchain and the packed tarball, its ignore file, and pnpm settings waiting this repository's release age with type stripping off", async () => {
    const fileText = fileTextPort();

    await runInstallProof(proofRequest({ fileText }));

    const written = vi.mocked(fileText.write).mock.calls;

    expect(written).toEqual([
      [
        {
          path: "/scratch/audit/package.json",
          text: `{
  "private": true,
  "type": "commonjs",
  "packageManager": "pnpm@10.34.9",
  "scripts": {
    "hone:check": "hone check --repo .",
    "hone:project": "hone project --repo .",
    "hone:upgrade": "hone upgrade --repo ."
  },
  "devDependencies": {
    "typescript": "4.8.4",
    "@hailstails/hone": "file:../package-tarball/hailstails-hone-0.0.0.tgz"
  }
}
`,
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
    const fileText = fileTextPort();

    await runInstallProof(
      proofRequest({ fileText, proofCases: [{ ...EXPECTING_PASS, typeStripping: "enabled" }] }),
    );

    const written = vi.mocked(fileText.write).mock.calls[2];

    expect(written).toEqual([
      { path: "/scratch/audit/.npmrc", text: "minimum-release-age=4320\n" },
    ]);
  });

  it("installs the consumer with pnpm, then runs git and both commands through its pnpm scripts, passing check's options after --", async () => {
    const commands = commandsReturning(EXITED_PASSING);

    await runInstallProof(proofRequest({ commands }));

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
    const commands = commandsReturning(EXITED_PASSING);

    await runInstallProof(
      proofRequest({
        commands,
        scratch: scratchPort({ realPathOf: realPathsOfTwoConsumers() }),
        proofCases: [EXPECTING_PASS, SECOND_CONSUMER],
      }),
    );

    expect(commands.run).toHaveBeenNthCalledWith(7, {
      command: "pnpm",
      arguments: ["install", "--ignore-scripts", "--prefer-offline", "--no-frozen-lockfile"],
      directory: "/scratch/second",
    });
  });

  it.each([
    { printed: "node_modules/@hailstails/hone/ADOPTING.md", exit: 0 },
    { printed: "node_modules/.pnpm/hone/node_modules/@hailstails/hone/ADOPTING.md", exit: 1 },
  ])(
    "expects the package's own pages through the consumer's node_modules link, not where pnpm put the package, given $printed",
    async ({ printed, exit }) => {
      const proofProcess = processPort();

      await runInstallProof(
        proofRequest({
          process: proofProcess,
          commands: commandsReturning({
            outcome: "exited",
            exitCode: 0,
            output: `read ${printed}\n`,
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
        }),
      );

      const report = reportOf({ process: proofProcess });

      expect(report.exits).toEqual([[{ code: exit }]]);
    },
  );

  it("copies only the consumer fixture: the package manager installs core", async () => {
    const scratch = scratchPort({});

    await runInstallProof(proofRequest({ scratch }));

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
    const scratch = scratchPort({});

    await runInstallProof(proofRequest({ scratch }));

    const created = vi.mocked(scratch.createTemporaryDirectory).mock.calls;

    expect(created).toEqual([[{ prefix: "hailstails-hone-install-proof-" }]]);
  });

  it("lists the installed package under the consumer's node_modules for the source check", async () => {
    const scratch = scratchPort({});

    await runInstallProof(proofRequest({ scratch }));

    const listed = vi.mocked(scratch.listTree).mock.calls;

    expect(listed).toEqual([[{ path: "/scratch/audit/node_modules/@hailstails/hone" }]]);
  });

  it("passes the source check when the installed package ships declaration files beside its modules", async () => {
    const proofProcess = processPort();

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        scratch: scratchPort({
          listTree: vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
            outcome: "ok",
            value: [
              ...INSTALLED_PACKAGE,
              { path: "api/audit.d.ts", name: "audit.d.ts", entryKind: "file" },
              { path: "api/audit.js", name: "audit.js", entryKind: "file" },
            ],
          }),
        }),
      }),
    );

    const report = reportOf({ process: proofProcess });

    expect(report.exits).toEqual([[{ code: 0 }]]);
  });

  it("type-checks a consumer project with the consumer's own installed tsc, judging its exit and output like a command", async () => {
    const proofProcess = processPort();
    const commands = commandsReturning({ outcome: "exited", exitCode: 0, output: "" });

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        commands,
        proofCases: [EXPECTING_TYPES],
      }),
    );

    const report = reportOf({ process: proofProcess });

    expect(commands.run).toHaveBeenLastCalledWith({
      command: "node",
      arguments: ["node_modules/typescript/bin/tsc", "--noEmit", "-p", "tsconfig.nodenext.json"],
      directory: "/scratch/typed",
    });
    expect(report.writes).toContainEqual([
      { text: "ok: typed tsc -p tsconfig.nodenext.json -> exit 0, output exactly as expected\n" },
    ]);
  });

  it("runs a workspace package's own lint script from the package folder, judging its exit and output like a command", async () => {
    const proofProcess = processPort();
    const commands = commandsReturning(EXITED_PASSING);

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        commands,
        proofCases: [
          {
            ...EXPECTING_PASS,
            actions: [
              {
                kind: "lint",
                directory: "packages/web",
                expectation: { exitCode: 0, output: [{ kind: "exact", text: "verdict: pass" }] },
              },
            ],
          },
        ],
      }),
    );

    const report = reportOf({ process: proofProcess });

    expect(commands.run).toHaveBeenLastCalledWith({
      command: "pnpm",
      arguments: ["run", "--silent", "lint"],
      directory: "/scratch/audit/packages/web",
    });
    expect(report.writes).toContainEqual([
      { text: "ok: audit lint in packages/web -> exit 0, output exactly as expected\n" },
    ]);
  });

  it("runs a consumer's own script with node from the consumer repo, judging its exit and output like a command", async () => {
    const proofProcess = processPort();
    const commands = commandsReturning({ outcome: "exited", exitCode: 0, output: "" });

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        commands,
        proofCases: [
          {
            ...EXPECTING_TYPES,
            actions: [
              { kind: "run", script: "tools/proof.ts", expectation: { exitCode: 0, output: [] } },
            ],
          },
        ],
      }),
    );

    const report = reportOf({ process: proofProcess });

    expect(commands.run).toHaveBeenLastCalledWith({
      command: "node",
      arguments: ["tools/proof.ts"],
      directory: "/scratch/typed",
    });
    expect(report.writes).toContainEqual([
      { text: "ok: typed node tools/proof.ts -> exit 0, output exactly as expected\n" },
    ]);
  });

  it("judges a consumer script's report with the platform's carriage returns read as plain line feeds", async () => {
    const proofProcess = processPort();

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        commands: commandsReturning({ outcome: "exited", exitCode: 0, output: "proved\r\n" }),
        proofCases: [
          {
            ...EXPECTING_TYPES,
            actions: [
              {
                kind: "run",
                script: "tools/proof.ts",
                expectation: { exitCode: 0, output: [{ kind: "exact", text: "proved" }] },
              },
            ],
          },
        ],
      }),
    );

    const report = reportOf({ process: proofProcess });

    expect(report.writes).toContainEqual([
      { text: "ok: typed node tools/proof.ts -> exit 0, output exactly as expected\n" },
    ]);
  });
  it("judges the compiler's report with the platform's carriage returns read as plain line feeds", async () => {
    const proofProcess = processPort();

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        commands: commandsReturning({
          outcome: "exited",
          exitCode: 0,
          output: "src/team.mts: reported\r\n  detail\r\n",
        }),
        proofCases: [
          {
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
          },
        ],
      }),
    );

    const report = reportOf({ process: proofProcess });

    expect(report.writes).toContainEqual([
      { text: "ok: typed tsc -p tsconfig.wrong.json -> exit 0, output exactly as expected\n" },
    ]);
  });

  it("exits 1 naming the count when the installed package holds a .ts file", async () => {
    const proofProcess = processPort();

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        scratch: scratchPort({
          listTree: vi.fn<ScratchFilesPort["listTree"]>().mockReturnValue({
            outcome: "ok",
            value: [
              ...INSTALLED_PACKAGE,
              { path: "core/check/run-check.ts", name: "run-check.ts", entryKind: "file" },
            ],
          }),
        }),
      }),
    );

    const report = reportOf({ process: proofProcess });

    expect(report).toEqual({
      writes: [
        [
          {
            text: "FAIL: audit installed package holds no TypeScript source to strip: found 1 .ts and 1 .js files under /scratch/audit/node_modules/@hailstails/hone\n",
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("exits 1 showing both texts when the projection differs from the expected text", async () => {
    const proofProcess = processPort();
    const expected = 'import piece0 from "./node_modules/@hailstails/hone/x.js";\n';

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        proofCases: [
          {
            ...EXPECTING_PASS,
            actions: [{ kind: "read", path: "disciplines.eslint.mjs", text: expected }],
          },
        ],
      }),
    );

    expect(proofProcess.writeOut).toHaveBeenLastCalledWith({
      text: 'FAIL: audit disciplines.eslint.mjs: expected "import piece0 from \\"./node_modules/@hailstails/hone/x.js\\";\\n", but it reads "import piece0 from \\"@hailstails/hone/src/infrastructure/engines/eslint/authored-class-or-this/class-keyword/eslint-plugin.js\\";\\n"\n',
    });
  });

  it("exits 1 when the built package prints a report whose finding line differs, though its exit and verdict match", async () => {
    const proofProcess = processPort();
    const altered =
      "findings (1)\nCD-23#export-test-sibling audit src/kept.ts:1:1 missing co-located *.test.ts(x) sibling\nverdict: fail\n";

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        commands: {
          run: vi
            .fn<CommandRunPort["run"]>()
            .mockReturnValueOnce(EXITED_PASSING)
            .mockReturnValueOnce(EXITED_PASSING)
            .mockReturnValueOnce(EXITED_PASSING)
            .mockReturnValueOnce(EXITED_PASSING)
            .mockReturnValue({ outcome: "exited", exitCode: 1, output: altered }),
        },
        proofCases: [
          {
            ...EXPECTING_PASS,
            actions: [
              {
                kind: "check",
                expectation: {
                  exitCode: 1,
                  output: [
                    { kind: "exact", text: "findings (1)" },
                    {
                      kind: "exact",
                      text: "CD-23#export-test-sibling audit src/kept.ts:1:0 missing co-located *.test.ts(x) sibling",
                    },
                    { kind: "exact", text: "verdict: fail" },
                  ],
                },
              },
            ],
          },
        ],
      }),
    );

    const report = reportOf({ process: proofProcess });

    expect(report).toEqual({
      writes: [
        [{ text: "ok: audit installed package holds no TypeScript source to strip\n" }],
        [
          {
            text: "ok: audit runs the package from node_modules/.pnpm/hone/node_modules/@hailstails/hone\n",
          },
        ],
        [
          {
            text: "ok: audit resolves zod 4.4.3 beside the package, within each published range, where pnpm installed it\n",
          },
        ],
        [
          {
            text: 'FAIL: audit check: expected exit 1 and output "findings (1)\\nCD-23#export-test-sibling audit src/kept.ts:1:0 missing co-located *.test.ts(x) sibling\\nverdict: fail\\n", got exit 1 and output "findings (1)\\nCD-23#export-test-sibling audit src/kept.ts:1:1 missing co-located *.test.ts(x) sibling\\nverdict: fail\\n"\n',
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("exits 1 with the FAIL line when a step's exit code does not meet its expectation", async () => {
    const proofProcess = processPort();

    await runInstallProof(proofRequest({ process: proofProcess, proofCases: [EXPECTING_FAIL] }));

    const report = reportOf({ process: proofProcess });

    expect(report).toEqual({
      writes: [
        [{ text: "ok: audit installed package holds no TypeScript source to strip\n" }],
        [
          {
            text: "ok: audit runs the package from node_modules/.pnpm/hone/node_modules/@hailstails/hone\n",
          },
        ],
        [
          {
            text: "ok: audit resolves zod 4.4.3 beside the package, within each published range, where pnpm installed it\n",
          },
        ],
        [
          {
            text: 'FAIL: audit check: expected exit 1 and output "verdict: fail\\n", got exit 0 and output "verdict: pass\\n"\n',
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("exits 1 naming each page the report links that the installed package does not hold", async () => {
    const proofProcess = processPort();
    const exists = vi
      .fn<FileTextPort["exists"]>()
      .mockReturnValueOnce("present")
      .mockReturnValueOnce("absent");

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        fileText: { ...fileTextPort(), exists },
        commands: commandsReturning({
          outcome: "exited",
          exitCode: 0,
          output:
            "kept: Kept. Read node_modules/@hailstails/hone/rules/typescript/symptoms.md#kept (node_modules/@hailstails/hone/rules/typescript/recipes/gone.md#kept)\n",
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
                    {
                      kind: "page-prose",
                      opens: "kept: ",
                      closes:
                        " Read node_modules/@hailstails/hone/rules/typescript/symptoms.md#kept (node_modules/@hailstails/hone/rules/typescript/recipes/gone.md#kept)",
                    },
                  ],
                },
              },
            ],
          },
        ],
      }),
    );
    const report = reportOf({ process: proofProcess });

    expect(exists.mock.calls).toEqual([
      [{ path: "/scratch/audit/node_modules/@hailstails/hone/rules/typescript/symptoms.md" }],
      [{ path: "/scratch/audit/node_modules/@hailstails/hone/rules/typescript/recipes/gone.md" }],
    ]);
    expect(report).toEqual({
      writes: [
        [{ text: "ok: audit installed package holds no TypeScript source to strip\n" }],
        [
          {
            text: "ok: audit runs the package from node_modules/.pnpm/hone/node_modules/@hailstails/hone\n",
          },
        ],
        [
          {
            text: "ok: audit resolves zod 4.4.3 beside the package, within each published range, where pnpm installed it\n",
          },
        ],
        [
          {
            text: "FAIL: audit check: the report names pages the installed package does not hold: node_modules/@hailstails/hone/rules/typescript/recipes/gone.md\n",
          },
        ],
      ],
      exits: [[{ code: 1 }]],
    });
  });

  it("removes the temporary consumer root when a step fails", async () => {
    const scratch = scratchPort({});

    await runInstallProof(proofRequest({ scratch, proofCases: [EXPECTING_FAIL] }));

    const removed = vi.mocked(scratch.removeTree).mock.calls;

    expect(removed).toEqual([[{ path: "/scratch" }]]);
  });

  it("exits 1 with pnpm's output when the consumer install fails, running nothing after it", async () => {
    const proofProcess = processPort();
    const commands = commandsReturning({
      outcome: "exited",
      exitCode: 1,
      output: "ERR_PNPM_FETCH_404",
    });

    await runInstallProof(proofRequest({ process: proofProcess, commands }));

    const runs = vi.mocked(commands.run).mock.calls.length;

    const report = reportOf({ process: proofProcess });

    expect({
      report,
      runs,
    }).toEqual({
      report: {
        writes: [
          [
            {
              text: "FAIL: pnpm install the packed tarball into audit: exit 1\nERR_PNPM_FETCH_404\n",
            },
          ],
        ],
        exits: [[{ code: 1 }]],
      },
      runs: 1,
    });
  });

  it("exits 1 with the packer's failure, running no consumer and removing the temporary root", async () => {
    const proofProcess = processPort();
    const scratch = scratchPort({});
    const commands = commandsReturning(EXITED_PASSING);

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        scratch,
        commands,
        packer: packerReturning({ outcome: "failed", error: "FAIL: bundle: Could not resolve" }),
      }),
    );

    const runs = vi.mocked(commands.run).mock.calls;
    const removed = vi.mocked(scratch.removeTree).mock.calls;

    const report = reportOf({ process: proofProcess });

    expect({
      report,
      runs,
      removed,
    }).toEqual({
      report: { writes: [[{ text: "FAIL: bundle: Could not resolve\n" }]], exits: [[{ code: 1 }]] },
      runs: [],
      removed: [[{ path: "/scratch" }]],
    });
  });

  it("exits 1 when the temporary consumer root cannot be removed after the steps pass", async () => {
    const proofProcess = processPort();

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        scratch: scratchPort({
          removeTree: vi.fn<ScratchFilesPort["removeTree"]>().mockReturnValue(SCRATCH_FAILURE),
        }),
      }),
    );

    const report = reportOf({ process: proofProcess });

    expect(report.exits).toEqual([[{ code: 1 }]]);
  });

  it("exits 1 creating nothing further when the temporary consumer root cannot be created", async () => {
    const proofProcess = processPort();
    const commands = commandsReturning(EXITED_PASSING);

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        commands,
        scratch: scratchPort({
          createTemporaryDirectory: vi
            .fn<ScratchFilesPort["createTemporaryDirectory"]>()
            .mockReturnValue(SCRATCH_FAILURE),
        }),
      }),
    );

    const runs = vi.mocked(commands.run).mock.calls;

    const report = reportOf({ process: proofProcess });

    expect({
      report,
      runs,
    }).toEqual({
      report: {
        writes: [[{ text: "FAIL: create the temporary consumer root: EBUSY: resource busy\n" }]],
        exits: [[{ code: 1 }]],
      },
      runs: [],
    });
  });

  it("exits 1 naming the package root it cannot locate from a module URL that is not a file", async () => {
    const proofProcess = processPort();

    await runInstallProof(
      proofRequest({ process: proofProcess, moduleUrl: "https://example.com/install-proof.ts" }),
    );

    const report = reportOf({ process: proofProcess });

    expect(report.exits).toEqual([[{ code: 1 }]]);
  });
});

const GIVEN_TARBALL = "/artefacts/hailstails-hone-1.0.0.tgz";

const COPIED_TARBALL = "/scratch/given-tarball/hailstails-hone.tgz";

describe("runInstallProof, given a tarball to prove", () => {
  it("copies the given tarball into the temporary root and installs that copy, packing nothing", async () => {
    const proofProcess = processPort(["--tarball", GIVEN_TARBALL]);
    const packer = packerReturning({ outcome: "ok", value: TARBALL });
    const scratch = scratchPort({});
    const fileText = fileTextPort();

    await runInstallProof(proofRequest({ process: proofProcess, packer, scratch, fileText }));

    const packed = vi.mocked(packer.pack).mock.calls;
    const copied = vi.mocked(scratch.copyTree).mock.calls[0];
    const manifest = vi.mocked(fileText.write).mock.calls[0];
    const report = reportOf({ process: proofProcess });

    expect({
      packed,
      copied,
      manifest,
      exits: report.exits,
    }).toEqual({
      packed: [],
      copied: [{ from: GIVEN_TARBALL, to: COPIED_TARBALL, disposition: expect.any(Function) }],
      manifest: [
        {
          path: "/scratch/audit/package.json",
          text: `{
  "private": true,
  "type": "commonjs",
  "packageManager": "pnpm@10.34.9",
  "scripts": {
    "hone:check": "hone check --repo .",
    "hone:project": "hone project --repo .",
    "hone:upgrade": "hone upgrade --repo ."
  },
  "devDependencies": {
    "typescript": "4.8.4",
    "@hailstails/hone": "file:../given-tarball/hailstails-hone.tgz"
  }
}
`,
        },
      ],
      exits: [[{ code: 0 }]],
    });
  });

  it("resolves a relative tarball path against the working directory", async () => {
    const scratch = scratchPort({});

    await runInstallProof(
      proofRequest({
        process: processPort(["--tarball", "artefacts/hailstails-hone-1.0.0.tgz"]),
        scratch,
      }),
    );

    const copied = vi.mocked(scratch.copyTree).mock.calls[0];

    expect(copied).toEqual([
      { from: GIVEN_TARBALL, to: COPIED_TARBALL, disposition: expect.any(Function) },
    ]);
  });
});

describe("runInstallProof, failing to take the given tarball", () => {
  it("exits 1 naming a relative tarball path it cannot resolve when the working directory is unusable, creating nothing", async () => {
    const proofProcess = processPort(["--tarball", "artefacts/hailstails-hone-1.0.0.tgz"]);
    const scratch = scratchPort({});

    await runInstallProof(
      proofRequest({
        process: proofProcess,
        scratch,
        path: createPathPort({ flavour: "posix", workingDirectory: () => "unusable" }),
      }),
    );

    const created = vi.mocked(scratch.createTemporaryDirectory).mock.calls;

    const report = reportOf({ process: proofProcess });

    expect({
      report,
      created,
    }).toEqual({
      report: {
        writes: [
          [
            {
              text: "FAIL: resolve artefacts/hailstails-hone-1.0.0.tgz: the working directory is unusable\n",
            },
          ],
        ],
        exits: [[{ code: 1 }]],
      },
      created: [],
    });
  });

  it("exits 1 naming the copy that failed, running no consumer and removing the temporary root", async () => {
    const proofProcess = processPort(["--tarball", GIVEN_TARBALL]);
    const commands = commandsReturning(EXITED_PASSING);
    const scratch = scratchPort({
      copyTree: vi.fn<ScratchFilesPort["copyTree"]>().mockReturnValue(SCRATCH_FAILURE),
    });

    await runInstallProof(proofRequest({ process: proofProcess, commands, scratch }));

    const runs = vi.mocked(commands.run).mock.calls;
    const removed = vi.mocked(scratch.removeTree).mock.calls;

    const report = reportOf({ process: proofProcess });

    expect({
      report,
      runs,
      removed,
    }).toEqual({
      report: {
        writes: [
          [
            {
              text: "FAIL: copy /artefacts/hailstails-hone-1.0.0.tgz into the temporary consumer root: EBUSY: resource busy\n",
            },
          ],
        ],
        exits: [[{ code: 1 }]],
      },
      runs: [],
      removed: [[{ path: "/scratch" }]],
    });
  });
});

describe("runInstallProof, taking its arguments", () => {
  it.each([
    {
      scriptArguments: ["--tarball"],
      shown: '["--tarball"]',
      failure:
        'FAIL: install-proof takes no arguments, to pack the package itself, or --tarball <path>, to prove a packed tarball; got ["--tarball"]\n',
    },
    {
      scriptArguments: ["--tarball", GIVEN_TARBALL, "--tarball", GIVEN_TARBALL],
      shown:
        '["--tarball","/artefacts/hailstails-hone-1.0.0.tgz","--tarball","/artefacts/hailstails-hone-1.0.0.tgz"]',
      failure:
        'FAIL: install-proof takes no arguments, to pack the package itself, or --tarball <path>, to prove a packed tarball; got ["--tarball","/artefacts/hailstails-hone-1.0.0.tgz","--tarball","/artefacts/hailstails-hone-1.0.0.tgz"]\n',
    },
    {
      scriptArguments: ["--pack"],
      shown: '["--pack"]',
      failure:
        'FAIL: install-proof takes no arguments, to pack the package itself, or --tarball <path>, to prove a packed tarball; got ["--pack"]\n',
    },
  ])(
    "exits 1 naming the arguments it takes, creating nothing, given $shown",
    async ({ scriptArguments, failure }) => {
      const proofProcess = processPort(scriptArguments);
      const scratch = scratchPort({});

      await runInstallProof(proofRequest({ process: proofProcess, scratch }));

      const created = vi.mocked(scratch.createTemporaryDirectory).mock.calls;

      const report = reportOf({ process: proofProcess });

      expect({
        report,
        created,
      }).toEqual({
        report: {
          writes: [
            [
              {
                text: failure,
              },
            ],
          ],
          exits: [[{ code: 1 }]],
        },
        created: [],
      });
    },
  );
});
