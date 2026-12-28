import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { EntryKindPort } from "../../../../application/ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { CheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../../domain/repository/absolute-paths.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import type { Result } from "../../../../domain/result.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../domain/runner/piece-failure-types.ts";
import type { Layer } from "../../../../domain/settings/conventions.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import type { TestFiles } from "../../../../domain/settings/test-files.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { createWalkerRunner } from "./create-walker-runner.ts";
import { createWalkerBinding } from "./pieces/walker-binding.ts";
import { CASE_ROOT } from "./pieces/walker-disk.ts";
import type {
  PreparedFileCheck,
  PreparedWalkerCheck,
  WholeRunWalkerPiece,
} from "./pieces/walker-piece.ts";
import { defaultTypeScriptModules } from "./toolchain/typescript-parse.ts";
import {
  createParsePort,
  defaultTypeScriptPeers,
  loadParsePort,
} from "./toolchain/typescript-toolchain.ts";

const INSTALL_ROOT = "/install";

const REPO_ROOT = "/repo";

const { default: syntaxApi } = await defaultTypeScriptModules.typescript();
const defaultParsePort = createParsePort({ syntaxApi });

const PIECE_ROOT = "/install/infrastructure/engines/walker/loop-keyword/loop-statement";
const ALPHA = "src/alpha.ts";
const CONFIG = "tsconfig.json";
const FIRST: CheckAddressText = "example#first-check";
const SECOND: CheckAddressText = "example#second-check";

const createBinding = (request: {
  readonly address: CheckAddressText;
  readonly module: string;
  readonly edition: Edition;
}): CheckBinding => ({
  address: request.address,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: PIECE_ROOT,
  settingValues: {},
  edition: request.edition,
  settings: { module: request.module },
});

const RUN = {
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  uncheckedPaths: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
} satisfies Omit<NamedEngineRunRequest, "judged" | "trackedPaths" | "repoRoot" | "installRoot">;

const DISK_READS = {
  readKind: expect.any(Function),
  readText: expect.any(Function),
  readRealPath: expect.any(Function),
};
const RUN_REPOSITORY = {
  readPresence: expect.any(Function),
  disk: { root: REPO_ROOT, ...DISK_READS },
  testFiles: RUN.testFiles,
  readChangedFiles: RUN.readChangedFiles,
};
const ALPHA_PREPARATION = {
  repository: { ...RUN_REPOSITORY, files: [ALPHA] },
  syntaxApi,
  uncheckedFiles: [],
};
const CASE_REPOSITORY = {
  files: [CONFIG],
  readPresence: expect.any(Function),
  disk: { root: CASE_ROOT, ...DISK_READS },
  testFiles: RUN.testFiles,
  readChangedFiles: expect.any(Function),
};

const SOURCE = "const a = 1;\nlet b = 2;\n";

const fileTextOf = (request: { readonly read: FileTextPort["read"] }): FileTextPort => ({
  read: request.read,
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  write: vi.fn<FileTextPort["write"]>(),
});

const modulesOf = (request: { readonly check: unknown }): ModuleLoaderPort => ({
  load: vi
    .fn<ModuleLoaderPort["load"]>()
    .mockResolvedValue({ outcome: "ok", value: { check: request.check } }),
});

const NOTHING_PROJECTED = {
  nativeExceptions: [],
  projection: "none",
  slices: [],
  misnamedRuleIds: [],
  unprojectedFolders: [],
};

const createTypedBinding = (edition: Edition): CheckBinding => ({
  ...createBinding({ address: FIRST, module: "typed.ts", edition }),
  settings: { module: "typed.ts", types: "read" },
  typeNeed: "needs-types",
});

const createTypedModules = (
  createFileCheck: PreparedWalkerCheck["createFileCheck"],
): ModuleLoaderPort =>
  modulesOf({
    check: {
      createPreparedCheck: () => ({
        outcome: "ok",
        value: { createFileCheck, readHits: () => ({ outcome: "ok", value: [] }) },
      }),
    },
  });

const LET_POSITION = 13;

const SKIPPED_FILE: Result<PreparedFileCheck, PieceFailure> = {
  outcome: "ok",
  value: { kind: "skipped" },
};

const createLetKeywordPiece = (config: RepoPath): WholeRunWalkerPiece => ({
  createPreparedCheck: () => ({
    outcome: "ok",
    value: {
      createFileCheck: vi
        .fn<PreparedWalkerCheck["createFileCheck"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            kind: "syntax",
            createObservers: ({ createAnchor }) => ({
              readHits: () => [
                {
                  check: FIRST,
                  anchor: createAnchor({ position: LET_POSITION }),
                  snippet: "let b = 2;",
                },
                { check: FIRST, anchor: createAnchor({ position: 0 }), snippet: "const a = 1;" },
                {
                  check: SECOND,
                  anchor: createAnchor({ position: LET_POSITION }),
                  snippet: "let b = 2;",
                },
                { check: SECOND, anchor: createAnchor({ position: 0 }), snippet: "const a = 1;" },
              ],
            }),
          },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: {
            kind: "complete",
            hits: [{ check: FIRST, anchor: { line: 1, column: 0 }, snippet: CONFIG }],
          },
        })
        .mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
      readHits: () => ({
        outcome: "ok",
        value: [
          {
            check: SECOND,
            file: config,
            anchor: { line: 1, column: 0 },
            snippet: "repository-wide",
          },
        ],
      }),
    },
  }),
});

const runnerWith = (request: {
  readonly fileText: FileTextPort;
  readonly modules: ModuleLoaderPort;
}) =>
  createWalkerRunner({
    fileText: request.fileText,
    modules: request.modules,
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    parse: defaultParsePort,
    entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("absent") },
  });

const createSkippingCheck = () =>
  vi.fn<WholeRunWalkerPiece["createPreparedCheck"]>().mockReturnValue({
    outcome: "ok",
    value: {
      createFileCheck: vi
        .fn<PreparedWalkerCheck["createFileCheck"]>()
        .mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
      readHits: vi
        .fn<PreparedWalkerCheck["readHits"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
    },
  });

it("loads TypeScript 6 from the development install", async () => {
  const loaded = await loadParsePort({
    peers: defaultTypeScriptPeers({
      installRoot: `${import.meta.dirname}/../../../../..`,
      installForm: "source",
    }),
  });

  assert(loaded.outcome === "ok");
  const { version } = loaded.value.syntaxApi;

  expect(version).toMatch(/^6\./);
});

describe("createWalkerRunner run", () => {
  it("walks every tracked path and reports each file's hits in source then check order, then each piece's finishing hits", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondBinding = createBinding({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const runner = runnerWith({
      fileText: fileTextOf({
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: SOURCE }),
      }),
      modules: modulesOf({ check: createLetKeywordPiece(config.value) }),
    });

    const runOutcome = await runner.run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value, config.value],
      uncheckedPaths: [],
      judged: [
        { binding: firstBinding, files: [alpha.value, config.value] },
        { binding: secondBinding, files: [alpha.value, config.value] },
      ],
    });

    expect(runOutcome).toEqual({
      outcome: "ok",
      value: {
        projection: "none",
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [
          { check: FIRST, file: ALPHA, anchor: { line: 1, column: 0 }, snippet: "const a = 1;" },
          { check: SECOND, file: ALPHA, anchor: { line: 1, column: 0 }, snippet: "const a = 1;" },
          { check: FIRST, file: ALPHA, anchor: { line: 2, column: 0 }, snippet: "let b = 2;" },
          { check: SECOND, file: ALPHA, anchor: { line: 2, column: 0 }, snippet: "let b = 2;" },
          { check: FIRST, file: CONFIG, anchor: { line: 1, column: 0 }, snippet: CONFIG },
          {
            check: SECOND,
            file: CONFIG,
            anchor: { line: 1, column: 0 },
            snippet: "repository-wide",
          },
        ],
        nativeExceptions: [],
        inapplicable: [],
        measured: [
          { check: FIRST, file: ALPHA },
          { check: SECOND, file: ALPHA },
          { check: FIRST, file: CONFIG },
          { check: SECOND, file: CONFIG },
        ],
      },
    });
  });

  it("reports a per-file piece's hits for each file it checks and no finishing hits", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const runner = runnerWith({
      fileText: fileTextOf({
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: SOURCE }),
      }),
      modules: modulesOf({
        check: {
          createPerFileCheck: () => ({
            outcome: "ok",
            value: {
              createFileCheck: () => ({
                outcome: "ok",
                value: {
                  kind: "complete",
                  hits: [{ check: FIRST, anchor: { line: 1, column: 0 }, snippet: "const a = 1;" }],
                },
              }),
            },
          }),
        },
      }),
    });

    const runOutcome = await runner.run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value],
      uncheckedPaths: [],
      judged: [{ binding, files: [alpha.value] }],
    });

    assert(runOutcome.outcome === "ok");
    expect(runOutcome.value.hits).toEqual([
      { check: FIRST, file: ALPHA, anchor: { line: 1, column: 0 }, snippet: "const a = 1;" },
    ]);
  });

  it("names a checked file whose types nothing covers, and no unchecked file", async () => {
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const paths = { alpha: ALPHA, unchecked: "src/unchecked.ts" };
    assert(areRepoPaths(paths));
    const { alpha, unchecked } = paths;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const createFileCheck = vi
      .fn<PreparedWalkerCheck["createFileCheck"]>()
      .mockReturnValue({ outcome: "ok", value: { kind: "typed", mapTypesToHits: () => [] } });
    const runner = runnerWith({
      fileText: fileTextOf({ read: () => ({ outcome: "ok", value: SOURCE }) }),
      modules: createTypedModules(createFileCheck),
    });

    const report = await runner.run({
      ...RUN,
      repoRoot,
      installRoot,
      trackedPaths: [alpha, unchecked],
      uncheckedPaths: [unchecked],
      judged: [{ binding: createTypedBinding(firstEdition.value), files: [alpha, unchecked] }],
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        measured: [],
        inapplicable: [],
        withoutTypes: [{ reason: "no-tsconfig", file: ALPHA }],
        projection: "none",
        slices: [],
        misnamedRuleIds: [],
        unprojectedFolders: [],
      },
    });
  });

  it("adds what a check that reads types found and measured to the report", async () => {
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const hit = { check: FIRST, anchor: { line: 2, column: 0 }, snippet: "let b = 2;" } as const;
    const createCompilerHost: typeof syntaxApi.createCompilerHost = (options) => ({
      ...syntaxApi.createCompilerHost(options),
      readFile: () => SOURCE,
    });
    const tsconfig = { fileNames: ["/repo/src/alpha.ts"], options: { noLib: true }, errors: [] };
    const getParsedCommandLineOfConfigFile = () => tsconfig;
    const runner = createWalkerRunner({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("absent") },
      fileText: fileTextOf({ read: () => ({ outcome: "ok", value: SOURCE }) }),
      modules: createTypedModules(() => ({
        outcome: "ok",
        value: { kind: "typed", mapTypesToHits: () => [hit] },
      })),
      parse: createParsePort({
        syntaxApi: { ...syntaxApi, getParsedCommandLineOfConfigFile, createCompilerHost },
      }),
    });

    const report = await runner.run({
      ...RUN,
      repoRoot,
      installRoot,
      trackedPaths: [alpha.value],
      judged: [{ binding: createTypedBinding(firstEdition.value), files: [alpha.value] }],
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_PROJECTED,
        hits: [{ ...hit, file: ALPHA }],
        measured: [{ check: FIRST, file: ALPHA }],
        inapplicable: [],
        withoutTypes: [],
      },
    });
  });

  it("adds the files a check that reads types skipped to the report", async () => {
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const runner = runnerWith({
      fileText: fileTextOf({ read: () => ({ outcome: "ok", value: SOURCE }) }),
      modules: createTypedModules(() => SKIPPED_FILE),
    });

    const report = await runner.run({
      ...RUN,
      repoRoot,
      installRoot,
      trackedPaths: [alpha.value],
      judged: [{ binding: createTypedBinding(firstEdition.value), files: [alpha.value] }],
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_PROJECTED,
        hits: [],
        measured: [],
        inapplicable: [{ check: FIRST, file: ALPHA }],
        withoutTypes: [],
      },
    });
  });

  it("fails when a check that reads types fails on a file", async () => {
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const error = {
      kind: "file-unparseable",
      file: alpha.value,
      detail: "unexpected token",
    } as const;
    const runner = runnerWith({
      fileText: fileTextOf({ read: () => ({ outcome: "ok", value: SOURCE }) }),
      modules: createTypedModules(() => ({ outcome: "failed", error })),
    });

    const report = await runner.run({
      ...RUN,
      repoRoot,
      installRoot,
      trackedPaths: [alpha.value],
      judged: [{ binding: createTypedBinding(firstEdition.value), files: [alpha.value] }],
    });

    expect(report).toEqual({ outcome: "failed", error: [error] });
  });

  it("reads no types when the run leaves typed checks to another run", async () => {
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const createFileCheck = vi
      .fn<PreparedWalkerCheck["createFileCheck"]>()
      .mockReturnValue({ outcome: "ok", value: { kind: "typed", mapTypesToHits: () => [] } });
    const runner = runnerWith({
      fileText: fileTextOf({ read: () => ({ outcome: "ok", value: SOURCE }) }),
      modules: createTypedModules(createFileCheck),
    });

    const report = await runner.run({
      ...RUN,
      repoRoot,
      installRoot,
      trackedPaths: [alpha.value],
      judged: [{ binding: createTypedBinding(firstEdition.value), files: [alpha.value] }],
      typedChecks: "elsewhere",
    });

    expect(report).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        measured: [],
        inapplicable: [],
        withoutTypes: [],
        projection: "none",
        slices: [],
        misnamedRuleIds: [],
        unprojectedFolders: [],
      },
    });
  });

  it("names skipped pairs separately from completed measurements", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondBinding = createBinding({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });

    const runOutcome = await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck: createSkippingCheck() } }),
    }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value, config.value],
      uncheckedPaths: [],
      judged: [
        { binding: firstBinding, files: [alpha.value, config.value] },
        { binding: secondBinding, files: [alpha.value, config.value] },
      ],
    });

    expect(runOutcome).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        measured: [],
        inapplicable: [
          { check: FIRST, file: ALPHA },
          { check: SECOND, file: ALPHA },
          { check: FIRST, file: CONFIG },
          { check: SECOND, file: CONFIG },
        ],
        projection: "none",
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
      },
    });
  });

  it("reads a file under the repository root", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondBinding = createBinding({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: SOURCE });

    await runnerWith({
      fileText: fileTextOf({ read }),
      modules: modulesOf({ check: createLetKeywordPiece(config.value) }),
    }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value, config.value],
      uncheckedPaths: [],
      judged: [
        { binding: firstBinding, files: [alpha.value, config.value] },
        { binding: secondBinding, files: [alpha.value, config.value] },
      ],
    });

    expect(read.mock.calls).toEqual([[{ path: "/repo/src/alpha.ts" }]]);
  });

  it("loads a module two bindings share once from the piece folder and prepares it with both bindings over the tracked paths", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondBinding = createBinding({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();
    const modules = modulesOf({ check: { createPreparedCheck } });

    await runnerWith({ fileText: fileTextOf({ read: vi.fn() }), modules }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value, config.value],
      uncheckedPaths: [],
      judged: [
        { binding: firstBinding, files: [alpha.value, config.value] },
        { binding: secondBinding, files: [alpha.value, config.value] },
      ],
    });

    expect(modules.load).toHaveBeenCalledExactlyOnceWith({
      path: "/install/infrastructure/engines/walker/loop-keyword/loop-statement/shared.ts",
    });
    expect(createPreparedCheck.mock.calls).toEqual([
      [
        {
          bindings: [firstBinding, secondBinding],
          repository: { ...RUN_REPOSITORY, files: [ALPHA, CONFIG] },
          syntaxApi,
          uncheckedFiles: [],
        },
      ],
    ]);
  });

  it("prepares each piece over the disk around the repository root", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondBinding = createBinding({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value, config.value],
      uncheckedPaths: [],
      judged: [
        { binding: firstBinding, files: [alpha.value, config.value] },
        { binding: secondBinding, files: [alpha.value, config.value] },
      ],
    });

    expect(createPreparedCheck.mock.calls).toEqual([
      [
        {
          bindings: [firstBinding, secondBinding],
          repository: { ...RUN_REPOSITORY, files: [ALPHA, CONFIG] },
          syntaxApi,
          uncheckedFiles: [],
        },
      ],
    ]);
  });

  it.each([
    {
      name: "TypeScript's own real path",
      paths: { realpath: (path: string) => `/real${path}` },
      realPath: "/real/repo/node_modules/core",
    },
    {
      name: "the path itself where TypeScript has no real path",
      paths: {},
      realPath: "/repo/node_modules/core",
    },
  ])("reads the disk's real path as $name", async ({ paths, realPath: expected }) => {
    const { realpath: hostRealpath, ...system } = syntaxApi.sys;
    const roots = { repoRoot: REPO_ROOT, installRoot: INSTALL_ROOT };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const createPreparedCheck = createSkippingCheck();
    await createWalkerRunner({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      parse: createParsePort({
        syntaxApi: { ...syntaxApi, sys: { ...system, ...paths } },
      }),
      entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("absent") },
    }).run({
      ...RUN,
      repoRoot,
      installRoot,
      trackedPaths: [alpha.value],
      uncheckedPaths: [],
      judged: [
        {
          binding: createBinding({
            address: FIRST,
            module: "shared.ts",
            edition: firstEdition.value,
          }),
          files: [alpha.value],
        },
      ],
    });
    const [call] = createPreparedCheck.mock.calls;
    assert(call !== undefined);
    const [{ repository }] = call;

    const realPath = repository.disk.readRealPath({ path: "/repo/node_modules/core" });

    expect(realPath).toBe(expected);
  });

  it("prepares each piece with the test files the run declares", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();
    const testFiles: TestFiles = {
      suffixes: ["spec"],
      folders: ["__tests__"],
      integrationSuffixes: ["integration"],
    };

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value],
      testFiles,
      judged: [{ binding: firstBinding, files: [alpha.value] }],
    });

    expect(createPreparedCheck.mock.calls).toEqual([
      [
        {
          bindings: [firstBinding],
          repository: { ...RUN_REPOSITORY, files: [ALPHA], testFiles },
          syntaxApi,
          uncheckedFiles: [],
        },
      ],
    ]);
  });

  it("hands each piece the run's read of the changed files, leaving it unread until a piece reads it", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();
    const readChangedFiles = vi.fn<NamedEngineRunRequest["readChangedFiles"]>();

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value],
      readChangedFiles,
      judged: [{ binding: firstBinding, files: [alpha.value] }],
    });

    expect(createPreparedCheck.mock.calls).toEqual([
      [
        {
          bindings: [firstBinding],
          repository: { ...RUN_REPOSITORY, files: [ALPHA], readChangedFiles },
          syntaxApi,
          uncheckedFiles: [],
        },
      ],
    ]);
    expect(readChangedFiles).not.toHaveBeenCalled();
  });

  it("hands the declared layers and generated files only to a piece whose check reads them", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const proof = createRepoPath("delivery/proof.ts");
    assert(proof.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const layers: readonly Layer[] = [
      { name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] },
    ];
    const generated = [{ files: ["src/generated/**"], outsideParty: "openapi" }];
    const reading = {
      ...createBinding({ address: FIRST, module: "reading.ts", edition: firstEdition.value }),
      conventions: ["generated", "layers"],
    } satisfies CheckBinding;
    const other = createBinding({
      address: SECOND,
      module: "other.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();

    const report = await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value],
      uncheckedPaths: [proof.value],
      layers,
      generated,
      judged: [
        { binding: reading, files: [alpha.value] },
        { binding: other, files: [alpha.value] },
      ],
    });

    expect(report.outcome).toBe("ok");
    expect(createPreparedCheck.mock.calls).toEqual([
      [
        {
          ...ALPHA_PREPARATION,
          bindings: [reading],
          layers,
          uncheckedFiles: [proof.value],
          generated,
        },
      ],
      [{ ...ALPHA_PREPARATION, bindings: [other], uncheckedFiles: [proof.value] }],
    ]);
  });

  it("hands every piece the unchecked files, and the declared fixture folders only to one whose check reads fixtures", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const orderFixture = createRepoPath("src/basket/testdata/order.ts");
    assert(orderFixture.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const reading = {
      ...createBinding({ address: FIRST, module: "reading.ts", edition: firstEdition.value }),
      conventions: ["fixtures"],
    } satisfies CheckBinding;
    const other = createBinding({
      address: SECOND,
      module: "other.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();

    const report = await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value],
      uncheckedPaths: [orderFixture.value],
      fixtures: [{ folders: ["."], names: ["testdata"] }],
      judged: [
        { binding: reading, files: [alpha.value] },
        { binding: other, files: [alpha.value] },
      ],
    });

    expect(report.outcome).toBe("ok");
    expect(createPreparedCheck.mock.calls).toEqual([
      [
        {
          ...ALPHA_PREPARATION,
          bindings: [reading],
          fixtures: [{ folders: ["."], names: ["testdata"] }],
          uncheckedFiles: [orderFixture.value],
        },
      ],
      [{ ...ALPHA_PREPARATION, bindings: [other], uncheckedFiles: [orderFixture.value] }],
    ]);
  });

  it("is piece-invalid without loading anything when a check's settings name a module outside its piece folder", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const modules = modulesOf({ check: createLetKeywordPiece(config.value) });
    const escaping = createBinding({
      address: FIRST,
      module: "../escape.ts",
      edition: firstEdition.value,
    });
    const refused = createWalkerBinding({ binding: escaping });
    assert(refused.outcome === "failed");

    const outcome = await runnerWith({ fileText: fileTextOf({ read: vi.fn() }), modules }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value, config.value],
      uncheckedPaths: [],
      judged: [{ binding: escaping, files: [alpha.value, config.value] }],
    });

    expect(outcome).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: {
            kind: "settings-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["module"],
                refusal: { kind: "text-misformed", form: "piece-module" },
              },
            ],
          },
        },
      ],
    });
    expect(modules.load).not.toHaveBeenCalled();
  });

  it("is file-unreadable with the port's detail when a file a piece reads cannot be read", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondBinding = createBinding({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "/repo/src/alpha.ts", detail: "denied" },
    });

    const runOutcome = await runnerWith({
      fileText: fileTextOf({ read }),
      modules: modulesOf({ check: createLetKeywordPiece(config.value) }),
    }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value, config.value],
      uncheckedPaths: [],
      judged: [
        { binding: firstBinding, files: [alpha.value, config.value] },
        { binding: secondBinding, files: [alpha.value, config.value] },
      ],
    });

    expect(runOutcome).toEqual({
      outcome: "failed",
      error: [{ kind: "file-unreadable", file: ALPHA, detail: "denied" }],
    });
  });

  it("is piece-invalid when a piece's readHits throws", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondBinding = createBinding({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const throwingPiece: WholeRunWalkerPiece = {
      createPreparedCheck: () => ({
        outcome: "ok",
        value: {
          createFileCheck: () => ({ outcome: "ok", value: { kind: "skipped" } }),
          readHits: () => assert.fail("readHits broke"),
        },
      }),
    };

    const runOutcome = await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: throwingPiece }),
    }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value, config.value],
      uncheckedPaths: [],
      judged: [
        { binding: firstBinding, files: [alpha.value, config.value] },
        { binding: secondBinding, files: [alpha.value, config.value] },
      ],
    });

    expect(runOutcome).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: { kind: "piece-text", text: "readHits broke" },
        },
      ],
    });
  });
  it("is piece-invalid naming the refused field when readHits answers outside its contract", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const hit = {
      check: FIRST,
      file: alpha.value,
      anchor: { line: 1, column: 0 },
      snippet: "let a = 1;",
    };
    const refusedPiece: WholeRunWalkerPiece = {
      createPreparedCheck: () => ({
        outcome: "ok",
        value: {
          createFileCheck: () => ({ outcome: "ok", value: { kind: "skipped" } }),
          readHits: () => ({
            outcome: "ok",
            value: [{ ...hit, alsoWrittenIn: { files: [alpha.value], more: -1 } }],
          }),
        },
      }),
    };

    const runOutcome = await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: refusedPiece }),
    }).run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value],
      judged: [{ binding, files: [alpha.value] }],
    });

    expect(runOutcome).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: {
            kind: "walker-answer-refused",
            contract: "hits",
            fields: [
              {
                kind: "field-refused",
                path: ["value", 0, "alsoWrittenIn", "more"],
                refusal: { kind: "number-too-small", minimum: 0 },
              },
            ],
          },
        },
      ],
    });
  });
  it("names every piece on version 2 names across files in one failure, each piece once", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const oldFileCheck = { outcome: "ok", value: { kind: "code-lines", finish: () => [] } };
    const createPiece = (createFileCheck: () => unknown) => ({
      createPreparedCheck: () => ({
        outcome: "ok",
        value: { createFileCheck, readHits: () => ({ outcome: "ok", value: [] }) },
      }),
    });
    const skippingFirst = vi.fn().mockReturnValueOnce(SKIPPED_FILE).mockReturnValue(oldFileCheck);
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValueOnce({ outcome: "ok", value: { check: createPiece(() => oldFileCheck) } })
      .mockResolvedValueOnce({ outcome: "ok", value: { check: createPiece(skippingFirst) } });
    const first = createBinding({
      address: FIRST,
      module: "first.ts",
      edition: firstEdition.value,
    });
    const second = createBinding({
      address: SECOND,
      module: "second.ts",
      edition: firstEdition.value,
    });
    const runner = runnerWith({ fileText: fileTextOf({ read: vi.fn() }), modules: { load } });

    const outcome = await runner.run({
      ...RUN,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      trackedPaths: [alpha.value, config.value],
      judged: [
        { binding: { ...first, pieceRoot: "/team/first" }, files: [alpha.value, config.value] },
        { binding: { ...second, pieceRoot: "/team/second" }, files: [alpha.value, config.value] },
      ],
    });

    const renamed = [{ old: "finish", current: "mapCodeLinesToHits" }];
    expect(outcome).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "pieces-on-old-names",
          pieces: [
            { pieceRoot: "/team/first", renamed },
            { pieceRoot: "/team/second", renamed },
          ],
        },
      ],
    });
  });
});

const EXPECTATION = "@ts-expect-" + "error";
const IGNORE = "@ts-" + "ignore";
const NOCHECK = "@ts-" + "nocheck";
const BETA = "src/beta.ts";
const SKIPPED = "src/skipped.ts";
const DIRECTIVE_FILES = [ALPHA, BETA, SKIPPED] as const;

const DIRECTIVE_SOURCE = `// ${NOCHECK}\n// ${EXPECTATION} legacy\nexport const a: number = "x";\n// ${IGNORE} reason (#42)\nexport const b = 1;\n// ordinary\n`;

const SYNTAX_FILE: Result<PreparedFileCheck, PieceFailure> = {
  outcome: "ok",
  value: { kind: "syntax", createObservers: () => ({ readHits: () => [] }) },
};

const pieceReadingAlphaThenBeta = (): WholeRunWalkerPiece => ({
  createPreparedCheck: vi.fn<WholeRunWalkerPiece["createPreparedCheck"]>().mockReturnValue({
    outcome: "ok",
    value: {
      createFileCheck: vi
        .fn<PreparedWalkerCheck["createFileCheck"]>()
        .mockReturnValueOnce(SYNTAX_FILE)
        .mockReturnValueOnce(SYNTAX_FILE)
        .mockReturnValue(SKIPPED_FILE),
      readHits: vi
        .fn<PreparedWalkerCheck["readHits"]>()
        .mockReturnValue({ outcome: "ok", value: [] }),
    },
  }),
});

const createEscapingBinding = (request: {
  readonly address: CheckAddressText;
  readonly escapingDirectives: readonly string[];
  readonly edition: Edition;
}): CheckBinding => ({
  ...createBinding({ address: request.address, module: "shared.ts", edition: request.edition }),
  settings: { module: "shared.ts", escapingDirectives: request.escapingDirectives },
});

const NOTHING_HIT = {
  projection: "none",
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
} as const;

const runDirectiveRepository = (request: {
  readonly judged: NamedEngineRunRequest["judged"];
  readonly files: readonly RepoPath[];
  readonly config: RepoPath;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}) => {
  return runnerWith({
    fileText: fileTextOf({
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: DIRECTIVE_SOURCE }),
    }),
    modules: modulesOf({ check: pieceReadingAlphaThenBeta() }),
  }).run({
    ...RUN,
    repoRoot: request.repoRoot,
    installRoot: request.installRoot,
    trackedPaths: [...request.files, request.config],
    uncheckedPaths: [],
    judged: request.judged,
  });
};

const createDisable = (request: {
  readonly check: CheckAddressText;
  readonly file: string;
  readonly line: number;
  readonly text: string;
}) => ({
  kind: "inline-disable",
  ...request,
  reach: "one-check",
  extent: "lines",
});

const BOTH_CHECKS_ON_ALPHA_AND_BETA = [
  { check: FIRST, file: ALPHA },
  { check: SECOND, file: ALPHA },
  { check: FIRST, file: BETA },
  { check: SECOND, file: BETA },
];
const BOTH_CHECKS_ON_SKIPPED_PATHS = [
  { check: FIRST, file: SKIPPED },
  { check: SECOND, file: SKIPPED },
  { check: FIRST, file: CONFIG },
  { check: SECOND, file: CONFIG },
];

describe("createWalkerRunner run, type directives a check declares as its escapes", () => {
  it("reports each declared directive, tracked reference or not, as an inline disable of that check in every file its piece reads", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const files = everyOk({ entries: DIRECTIVE_FILES, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const directiveOutcome = await runDirectiveRepository({
      files: files.value,
      config: config.value,
      judged: [
        {
          binding: createEscapingBinding({
            address: FIRST,
            escapingDirectives: [EXPECTATION, IGNORE, NOCHECK],
            edition: firstEdition.value,
          }),
          files: [...files.value, config.value],
        },
      ],
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });

    expect(directiveOutcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_HIT,
        nativeExceptions: [
          {
            ...createDisable({ check: FIRST, file: ALPHA, line: 1, text: `// ${NOCHECK}` }),
            extent: "to-end-of-file",
          },
          createDisable({ check: FIRST, file: ALPHA, line: 2, text: `// ${EXPECTATION} legacy` }),
          createDisable({ check: FIRST, file: ALPHA, line: 4, text: `// ${IGNORE} reason (#42)` }),
          {
            ...createDisable({ check: FIRST, file: BETA, line: 1, text: `// ${NOCHECK}` }),
            extent: "to-end-of-file",
          },
          createDisable({ check: FIRST, file: BETA, line: 2, text: `// ${EXPECTATION} legacy` }),
          createDisable({ check: FIRST, file: BETA, line: 4, text: `// ${IGNORE} reason (#42)` }),
        ],
        measured: [
          { check: FIRST, file: ALPHA },
          { check: FIRST, file: BETA },
        ],
        inapplicable: [
          { check: FIRST, file: SKIPPED },
          { check: FIRST, file: CONFIG },
        ],
      },
    });
  });

  it("reports only the directives each check declares, and none for a check that declares none", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const files = everyOk({ entries: DIRECTIVE_FILES, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const directiveOutcome = await runDirectiveRepository({
      files: files.value,
      config: config.value,
      judged: [
        {
          binding: createEscapingBinding({
            address: FIRST,
            escapingDirectives: [IGNORE],
            edition: firstEdition.value,
          }),
          files: [...files.value, config.value],
        },
        {
          binding: createBinding({
            address: SECOND,
            module: "shared.ts",
            edition: firstEdition.value,
          }),
          files: [...files.value, config.value],
        },
      ],
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });

    expect(directiveOutcome).toEqual({
      outcome: "ok",
      value: {
        projection: "none",
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        hits: [],
        nativeExceptions: [
          createDisable({ check: FIRST, file: ALPHA, line: 4, text: `// ${IGNORE} reason (#42)` }),
          createDisable({ check: FIRST, file: BETA, line: 4, text: `// ${IGNORE} reason (#42)` }),
        ],
        measured: BOTH_CHECKS_ON_ALPHA_AND_BETA,
        inapplicable: BOTH_CHECKS_ON_SKIPPED_PATHS,
      },
    });
  });
});

describe("createWalkerRunner run, type directives several bindings or conform meet", () => {
  it("reports one inline disable per declaring check, in check order, for a directive two bindings declare", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const files = everyOk({ entries: DIRECTIVE_FILES, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const directiveOutcome = await runDirectiveRepository({
      files: files.value,
      config: config.value,
      judged: [
        {
          binding: createEscapingBinding({
            address: FIRST,
            escapingDirectives: [EXPECTATION],
            edition: firstEdition.value,
          }),
          files: [...files.value, config.value],
        },
        {
          binding: createEscapingBinding({
            address: SECOND,
            escapingDirectives: [EXPECTATION],
            edition: firstEdition.value,
          }),
          files: [...files.value, config.value],
        },
      ],
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });

    expect(directiveOutcome).toEqual({
      outcome: "ok",
      value: {
        ...NOTHING_HIT,
        nativeExceptions: [
          createDisable({ check: FIRST, file: ALPHA, line: 2, text: `// ${EXPECTATION} legacy` }),
          createDisable({ check: SECOND, file: ALPHA, line: 2, text: `// ${EXPECTATION} legacy` }),
          createDisable({ check: FIRST, file: BETA, line: 2, text: `// ${EXPECTATION} legacy` }),
          createDisable({ check: SECOND, file: BETA, line: 2, text: `// ${EXPECTATION} legacy` }),
        ],
        measured: BOTH_CHECKS_ON_ALPHA_AND_BETA,
        inapplicable: BOTH_CHECKS_ON_SKIPPED_PATHS,
      },
    });
  });

  it("gives conform's verdict no line for a directive", async () => {
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const runner = runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: pieceReadingAlphaThenBeta() }),
    });

    const conformance = await runner.conform({
      bindings: [
        createEscapingBinding({
          address: FIRST,
          escapingDirectives: [IGNORE],
          edition: firstEdition.value,
        }),
      ],
      cases: [
        { name: "a directive", fileName: alpha.value, source: DIRECTIVE_SOURCE, expectedLines: [] },
      ],
    });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [{ check: FIRST, caseName: "a directive", flaggedLines: [] }],
    });
  });

  it("is piece-invalid when a check declares an escape the compiler does not honour", async () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const files = everyOk({ entries: DIRECTIVE_FILES, resolve: createRepoPath });
    assert(files.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const directiveOutcome = await runDirectiveRepository({
      files: files.value,
      config: config.value,
      judged: [
        {
          binding: createEscapingBinding({
            address: FIRST,
            escapingDirectives: ["@ts-check"],
            edition: firstEdition.value,
          }),
          files: [...files.value, config.value],
        },
      ],
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });

    expect(directiveOutcome).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: {
            kind: "settings-refused",
            fields: [
              {
                kind: "field-refused",
                path: ["escapingDirectives", 0],
                refusal: {
                  kind: "value-not-allowed",
                  allowed: [EXPECTATION, "@ts-ignore", "@ts-nocheck"],
                },
              },
            ],
          },
        },
      ],
    });
  });
});

describe("createWalkerRunner conform", () => {
  it("returns each case's flagged lines in case order from its own source, reading no file", async () => {
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const read = vi.fn<FileTextPort["read"]>();
    const createPreparedCheck: WholeRunWalkerPiece["createPreparedCheck"] = () => ({
      outcome: "ok",
      value: {
        createFileCheck: () => ({
          outcome: "ok",
          value: {
            kind: "syntax",
            createObservers: ({ createAnchor }) => ({
              readHits: () => [
                {
                  check: FIRST,
                  anchor: createAnchor({ position: LET_POSITION }),
                  snippet: "let b = 2;",
                },
                { check: FIRST, anchor: createAnchor({ position: 0 }), snippet: "const a = 1;" },
              ],
            }),
          },
        }),
        readHits: () => ({
          outcome: "ok",
          value: [
            {
              check: SECOND,
              file: config.value,
              anchor: { line: 1, column: 0 },
              snippet: "repository-wide",
            },
          ],
        }),
      },
    });
    const runner = runnerWith({
      fileText: fileTextOf({ read }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    });

    const conformance = await runner.conform({
      bindings: [firstBinding],
      cases: [
        { name: "let on line two", fileName: alpha.value, source: SOURCE, expectedLines: [1, 2] },
        {
          name: "let on line one",
          fileName: alpha.value,
          source: "let b = 2;",
          expectedLines: [1],
        },
      ],
    });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [
        { check: FIRST, caseName: "let on line two", flaggedLines: [1, 2] },
        { check: FIRST, caseName: "let on line one", flaggedLines: [1] },
      ],
    });
    expect(read).not.toHaveBeenCalled();
  });

  it("keeps repository hits for a different check out of a single case", async () => {
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding = createBinding({ address: FIRST, module: "shared.ts", edition: edition.value });
    const createPreparedCheck: WholeRunWalkerPiece["createPreparedCheck"] = () => ({
      outcome: "ok",
      value: {
        createFileCheck: () => ({
          outcome: "ok",
          value: {
            kind: "complete",
            hits: [
              { check: FIRST, anchor: { line: 1, column: 0 }, snippet: "const a = 1;" },
              { check: FIRST, anchor: { line: 2, column: 0 }, snippet: "let b = 2;" },
            ],
          },
        }),
        readHits: () => ({
          outcome: "ok",
          value: [
            {
              check: SECOND,
              file: config.value,
              anchor: { line: 3, column: 0 },
              snippet: "const c = 3;",
            },
          ],
        }),
      },
    });
    const runner = runnerWith({
      fileText: fileTextOf({ read: vi.fn<FileTextPort["read"]>() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    });
    const example = {
      name: "first two lines",
      fileName: config.value,
      source: "const a = 1;\nlet b = 2;\nconst c = 3;\n",
      expectedLines: [1, 2],
    };

    const conformance = await runner.conform({ bindings: [binding], cases: [example] });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [{ check: FIRST, caseName: "first two lines", flaggedLines: [1, 2] }],
    });
  });

  it("prepares a case once for several checks and gives each check the lines of its own hits", async () => {
    const alpha = createRepoPath(ALPHA);
    assert(alpha.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const secondBinding = createBinding({
      address: SECOND,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = vi
      .fn<WholeRunWalkerPiece["createPreparedCheck"]>()
      .mockReturnValue({
        outcome: "ok",
        value: {
          createFileCheck: () => ({
            outcome: "ok",
            value: {
              kind: "syntax",
              createObservers: ({ createAnchor }) => ({
                readHits: () => [
                  {
                    check: SECOND,
                    anchor: createAnchor({ position: LET_POSITION }),
                    snippet: "let b = 2;",
                  },
                ],
              }),
            },
          }),
          readHits: () => ({ outcome: "ok", value: [] }),
        },
      });
    const runner = runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    });

    const conformance = await runner.conform({
      bindings: [firstBinding, secondBinding],
      cases: [
        { name: "let on line two", fileName: alpha.value, source: SOURCE, expectedLines: [2] },
      ],
    });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [
        { check: FIRST, caseName: "let on line two", flaggedLines: [] },
        { check: SECOND, caseName: "let on line two", flaggedLines: [2] },
      ],
    });
    expect(createPreparedCheck).toHaveBeenCalledOnce();
  });

  it("prepares a case with its alongside files and keeps only the lines flagged in the case's own file", async () => {
    const paths = { alpha: ALPHA, beta: BETA };
    assert(areRepoPaths(paths));
    const { alpha, beta } = paths;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = vi
      .fn<WholeRunWalkerPiece["createPreparedCheck"]>()
      .mockReturnValue({
        outcome: "ok",
        value: {
          createFileCheck: vi
            .fn<PreparedWalkerCheck["createFileCheck"]>()
            .mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
          readHits: () => ({
            outcome: "ok",
            value: [
              { check: FIRST, file: alpha, anchor: { line: 2, column: 0 }, snippet: "/x/" },
              { check: FIRST, file: beta, anchor: { line: 3, column: 0 }, snippet: "/x/" },
            ],
          }),
        },
      });

    const conformance = await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).conform({
      bindings: [firstBinding],
      cases: [
        {
          name: "a copy in another file",
          fileName: alpha,
          source: "const a = 1;\nconst b = /x/;\n",
          expectedLines: [2],
          alongside: [{ fileName: beta, source: "const c = 1;\n\nconst d = /x/;\n" }],
        },
      ],
    });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [{ check: FIRST, caseName: "a copy in another file", flaggedLines: [2] }],
    });
    expect(createPreparedCheck.mock.calls).toEqual([
      [
        {
          bindings: [firstBinding],
          repository: { ...CASE_REPOSITORY, files: [ALPHA, BETA] },
          syntaxApi,
          uncheckedFiles: [],
        },
      ],
    ]);
  });

  it("gives a piece an alongside file as present and readable on the case's disk", async () => {
    const paths = { alpha: ALPHA, beta: BETA };
    assert(areRepoPaths(paths));
    const { alpha, beta } = paths;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const createPreparedCheck = createSkippingCheck();
    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).conform({
      bindings: [
        createBinding({ address: FIRST, module: "shared.ts", edition: firstEdition.value }),
      ],
      cases: [
        {
          name: "a copy in another file",
          fileName: alpha,
          source: "const b = /x/;\n",
          expectedLines: [],
          alongside: [{ fileName: beta, source: "const d = /x/;\n" }],
        },
      ],
    });
    const [preparation] = createPreparedCheck.mock.calls;
    assert.isDefined(preparation);
    const [{ repository }] = preparation;

    const presence = repository.readPresence({ file: beta });
    const text = repository.disk.readText({ path: `${CASE_ROOT}/${BETA}` });

    expect(presence).toBe("present");
    expect(text).toEqual({ outcome: "ok", value: "const d = /x/;\n" });
  });

  it("hands a piece that reads types a case's alongside file, though the case's own file doesn't import it", async () => {
    const paths = { alpha: ALPHA, beta: BETA };
    assert(areRepoPaths(paths));
    const { alpha, beta } = paths;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const hit = { check: FIRST, anchor: { line: 2, column: 0 }, snippet: "const b = 2;" } as const;
    const runner = runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: createTypedModules(() => ({
        outcome: "ok",
        value: { kind: "typed", mapTypesToHits: () => [hit] },
      })),
    });

    const conformance = await runner.conform({
      bindings: [createTypedBinding(firstEdition.value)],
      cases: [
        {
          name: "two files",
          fileName: alpha,
          source: "const a = 1;\nconst b = 2;\n",
          expectedLines: [2],
          alongside: [{ fileName: beta, source: "const c = 3;\n" }],
        },
      ],
    });

    expect(conformance).toEqual({
      outcome: "ok",
      value: [{ check: FIRST, caseName: "two files", flaggedLines: [2] }],
    });
  });

  it("prepares each case over a disk holding only that case's file under the case root", async () => {
    const configPath = createRepoPath(CONFIG);
    assert(configPath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).conform({
      bindings: [firstBinding],
      cases: [{ name: "config", fileName: configPath.value, source: "{}", expectedLines: [] }],
    });

    expect(createPreparedCheck.mock.calls).toEqual([
      [{ bindings: [firstBinding], repository: CASE_REPOSITORY, syntaxApi, uncheckedFiles: [] }],
    ]);
  });

  it("hands a case's declared layers to a piece that reads them", async () => {
    const configPath = createRepoPath(CONFIG);
    assert(configPath.outcome === "ok");
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const layers: readonly Layer[] = [
      { name: "domain", role: "domain", folders: [domainFolder.value], reaches: [] },
    ];
    const createPreparedCheck = createSkippingCheck();

    const binding: CheckBinding = { ...firstBinding, conventions: ["layers"] };

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).conform({
      bindings: [binding],
      cases: [
        { name: "config", fileName: configPath.value, source: "{}", expectedLines: [], layers },
      ],
    });

    expect(createPreparedCheck.mock.calls).toEqual([
      [{ bindings: [binding], repository: CASE_REPOSITORY, syntaxApi, layers, uncheckedFiles: [] }],
    ]);
  });

  it("hands a case the usual fixture folder names when its piece reads fixtures", async () => {
    const configPath = createRepoPath(CONFIG);
    assert(configPath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();

    const binding: CheckBinding = { ...firstBinding, conventions: ["fixtures"] };

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).conform({
      bindings: [binding],
      cases: [{ name: "config", fileName: configPath.value, source: "{}", expectedLines: [] }],
    });

    expect(createPreparedCheck.mock.calls).toEqual([
      [
        {
          bindings: [binding],
          repository: CASE_REPOSITORY,
          syntaxApi,
          fixtures: [{ folders: ["."], names: ["fixtures", "__fixtures__", "test-fixtures"] }],
          uncheckedFiles: [],
        },
      ],
    ]);
  });

  it("prepares each case with the default test files, which count only .test files", async () => {
    const configPath = createRepoPath(CONFIG);
    assert(configPath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).conform({
      bindings: [firstBinding],
      cases: [{ name: "config", fileName: configPath.value, source: "{}", expectedLines: [] }],
    });

    expect(createPreparedCheck.mock.calls).toEqual([
      [
        {
          bindings: [firstBinding],
          repository: {
            ...CASE_REPOSITORY,
            testFiles: {
              suffixes: ["test", "spec"],
              folders: [],
              integrationSuffixes: ["integration"],
            },
          },
          syntaxApi,
          uncheckedFiles: [],
        },
      ],
    ]);
  });

  it("prepares each case over a repository whose changed files are unavailable, since a case has no base revision", async () => {
    const configPath = createRepoPath(CONFIG);
    assert(configPath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).conform({
      bindings: [firstBinding],
      cases: [{ name: "config", fileName: configPath.value, source: "{}", expectedLines: [] }],
    });
    const [checkCall] = createPreparedCheck.mock.calls;
    assert.isDefined(checkCall);
    const [{ repository }] = checkCall;
    const changed = repository.readChangedFiles();

    expect(changed).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("prepares each case over a repository holding only that case's file", async () => {
    const configPath = createRepoPath(CONFIG);
    assert(configPath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const firstBinding = createBinding({
      address: FIRST,
      module: "shared.ts",
      edition: firstEdition.value,
    });
    const createPreparedCheck = createSkippingCheck();

    await runnerWith({
      fileText: fileTextOf({ read: vi.fn() }),
      modules: modulesOf({ check: { createPreparedCheck } }),
    }).conform({
      bindings: [firstBinding],
      cases: [{ name: "config", fileName: configPath.value, source: "{}", expectedLines: [] }],
    });

    expect(createPreparedCheck.mock.calls).toEqual([
      [{ bindings: [firstBinding], repository: CASE_REPOSITORY, syntaxApi, uncheckedFiles: [] }],
    ]);
  });
});
