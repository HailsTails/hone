import { assert, describe, expect, it, vi } from "vitest";

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type {
  RunnerLocation,
  RunnerModuleOf,
} from "../../../../application/ports/engine/runner-location.ts";
import type { RunnerCall } from "../../../../application/ports/engine/runner-module.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../../domain/repository/absolute-paths.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import {
  VENDORED_CHANGES_WITHOUT_BASE,
  type VendoredChanges,
} from "../../../../domain/repository/vendored-changes.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding, LintCheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { CheckHit } from "../../../../domain/runner/check-observations.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { createNamedEnginePort, createRunnerLoader, mapReportToEngineRun } from "./engine-run.ts";

const REPO = "/repo";
const INSTALL = "/install";

const FILE_A = "src/a.ts";

const namedRunner = () => ({
  fileScope: "tracked",
  projectedKinds: [],
  run: vi.fn(),
  conform: vi.fn(),
  project: vi.fn(),
});

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

const LOCATION = {
  engine: "walker",
  moduleExtension: ".ts",
  path: POSIX_PATH,
  modules: { load: vi.fn<ModuleLoaderPort["load"]>() },
} satisfies Omit<RunnerLocation, "installRoot">;
const READ_VENDORED_CHANGES = () => VENDORED_CHANGES_WITHOUT_BASE;
const WALKER_LOCATION = { ...LOCATION, readVendoredChanges: READ_VENDORED_CHANGES };

describe("createRunnerLoader", () => {
  it("loads a named runner through the runner module it is given, at the selected engine’s location", async () => {
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: namedRunner() } });
    const loadedNamedRunnerOf = createRunnerLoader({ runnerModuleOf });

    const loadedRunner = loadedNamedRunnerOf({ ...LOCATION, installRoot: installRoot.value });

    await expect(loadedRunner).resolves.toEqual({
      outcome: "ok",
      value: {
        fileScope: "tracked",
        projectedKinds: [],
        run: expect.any(Function),
        conform: expect.any(Function),
        project: expect.any(Function),
      },
    });
    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith({
      ...LOCATION,
      installRoot: installRoot.value,
    });
  });

  it.each([
    {
      field: "namedChecksRunner",
      exported: {},
      refused: { kind: "field-refused", path: ["namedChecksRunner"], refusal: { kind: "missing" } },
    },
    {
      field: "fileScope",
      exported: { namedChecksRunner: { ...namedRunner(), fileScope: "unknown" } },
      refused: {
        kind: "field-refused",
        path: ["namedChecksRunner", "fileScope"],
        refusal: { kind: "value-not-allowed", allowed: ["tracked", "typescript"] },
      },
    },
    {
      field: "conform",
      exported: { namedChecksRunner: { ...namedRunner(), conform: undefined } },
      refused: {
        kind: "field-refused",
        path: ["namedChecksRunner", "conform"],
        refusal: { kind: "missing" },
      },
    },
    {
      field: "project",
      exported: { namedChecksRunner: { ...namedRunner(), project: undefined } },
      refused: {
        kind: "field-refused",
        path: ["namedChecksRunner", "project"],
        refusal: { kind: "missing" },
      },
    },
  ])("refuses an invalid runner export at $field", async ({ exported, refused }) => {
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: exported });
    const loadedNamedRunnerOf = createRunnerLoader({ runnerModuleOf });

    const loadedRunner = loadedNamedRunnerOf({ ...LOCATION, installRoot: installRoot.value });

    await expect(loadedRunner).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "engine-invalid",
        engine: "walker",
        fault: { kind: "module-refused", fields: [refused] },
      },
    });
  });

  it("preserves the module loader’s failure detail", async () => {
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "module-unloadable", path: "/install/runner.ts", detail: "install missing" },
    });
    const loadedNamedRunnerOf = createRunnerLoader({ runnerModuleOf });

    const loadedRunner = loadedNamedRunnerOf({ ...LOCATION, installRoot: installRoot.value });

    await expect(loadedRunner).resolves.toEqual({
      outcome: "failed",
      error: {
        kind: "engine-invalid",
        engine: "walker",
        fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "install missing" },
      },
    });
  });
});

const BINDING = {
  address: "leftover-debugging#debug-call",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/pieces/debug-call",
  settings: { module: "debug-call.ts" },
  settingValues: {},
} satisfies Omit<CheckBinding, "edition">;

const CONFIG = "tsconfig.json";
const ESLINT_BINDING = {
  ...BINDING,
  ruleSet: "hone",
  address: "leftover-debugging#debug-statement",
  engine: "eslint",
  checkOptions: { kind: "piece" },
} satisfies Omit<LintCheckBinding, "edition">;
const REQUEST = {
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: [],
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  uncheckedPaths: [],
} satisfies Omit<
  NamedEngineRunRequest,
  "bindings" | "files" | "trackedPaths" | "repoRoot" | "installRoot"
>;

const createRequest = (paths: {
  readonly file: RepoPath;
  readonly config: RepoPath;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}): Omit<NamedEngineRunRequest, "bindings"> => ({
  ...REQUEST,
  repoRoot: paths.repoRoot,
  installRoot: paths.installRoot,
  files: [paths.file],
  trackedPaths: [paths.file, paths.config],
  uncheckedPaths: [],
});

const MEASURED_REPORT = {
  hits: [],
  nativeExceptions: [],
  measured: [{ check: BINDING.address, file: CONFIG }],
  projection: "none",
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

describe("createNamedEnginePort", () => {
  it("returns the runner load failure for the requested engine", async () => {
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "failed",
      error: { kind: "module-unloadable", path: "/install/runner.ts", detail: "install missing" },
    });
    const engine = createNamedEnginePort({ runnerModuleOf });

    const loaded = await engine.load({ ...WALKER_LOCATION, installRoot: installRoot.value });

    expect(loaded).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-invalid",
        engine: "walker",
        fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "install missing" },
      },
    });
  });

  it("passes only the engine's named bindings and accepts a walker measurement on a tracked config file", async () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { file: FILE_A, config: CONFIG };
    assert(areRepoPaths(paths));
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const request: NamedEngineRunRequest = {
      ...createRequest({ ...paths, ...roots }),
      bindings: [binding, { ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const inapplicable = [{ check: BINDING.address, file: FILE_A }];
    const run = vi
      .fn<RunnerCall>()
      .mockResolvedValue({ outcome: "ok", value: { ...MEASURED_REPORT, inapplicable } });
    const runner = {
      fileScope: "tracked",
      projectedKinds: [],
      run,
      conform: vi.fn(),
      project: vi.fn(),
    };

    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: runner } });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...WALKER_LOCATION,
      installRoot: roots.installRoot,
    });
    assert(engine.outcome === "ok");

    const measuredRun = await engine.value.run(request);

    expect(measuredRun).toEqual({
      outcome: "ok",
      value: {
        ...MEASURED_REPORT,
        engine: "walker",
        coverableKinds: [],
        coverage: {
          kind: "scoped",
          candidateFiles: [FILE_A, CONFIG],
          inapplicable: [{ check: BINDING.address, file: FILE_A, ruleSet: "hone" }],
        },
        measured: [{ check: BINDING.address, file: CONFIG, ruleSet: "hone" }],
        comparedOutputs: [],
      },
    });
    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith({
      ...LOCATION,
      installRoot: roots.installRoot,
    });
    expect(run).toHaveBeenCalledExactlyOnceWith({
      ...request,
      bindings: [binding],
      readVendoredChanges: READ_VENDORED_CHANGES,
    });
  });

  it("honors the runner's TypeScript scope even when the engine is walker", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const request: NamedEngineRunRequest = {
      ...createRequest({
        file: file.value,
        config: config.value,
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
      bindings: [binding, { ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const runner = {
      fileScope: "typescript",
      projectedKinds: [],
      run: vi.fn<RunnerCall>().mockResolvedValue({
        outcome: "ok",
        value: { ...MEASURED_REPORT, inapplicable: [] },
      }),
      conform: vi.fn(),
      project: vi.fn(),
    };
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: runner } });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...WALKER_LOCATION,
      installRoot: installRoot.value,
    });
    assert(engine.outcome === "ok");

    const reported = await engine.value.run(request);

    expect(reported).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "walker",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: {
              kind: "pair-not-requested",
              observed: "measured",
              check: "leftover-debugging#debug-call",
              file: "tsconfig.json",
            },
          },
        ],
      },
    });
  });

  it("refuses a version one slice result during a regular named run", async () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { file: FILE_A, config: CONFIG };
    assert(areRepoPaths(paths));
    const request: NamedEngineRunRequest = {
      ...createRequest({ ...paths, ...roots }),
      bindings: [{ ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const runner = {
      ...namedRunner(),
      run: vi.fn<RunnerCall>().mockResolvedValue({
        outcome: "ok",
        value: {
          hits: [],
          nativeExceptions: [],
          measured: [],
          inapplicable: [],
          projection: "none",
          slices: [{ file: "packages/example/disciplines.eslint.mjs", state: "not-applied" }],
          unprojectedFolders: [],
          misnamedRuleIds: [],
        },
      }),
    };
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: runner } });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...LOCATION,
      installRoot: roots.installRoot,
      engine: "eslint",
      projectionKind: "mjs",
    });
    assert(engine.outcome === "ok");
    const refused = {
      kind: "field-refused",
      path: ["value", "slices", 0, "state"],
      refusal: { kind: "value-not-allowed", allowed: expect.any(Array) },
    };

    const reported = await engine.value.run(request);

    expect(reported).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: { kind: "output-refused", fields: [refused] },
          },
        ],
      },
    });
  });

  it("refuses a measurement for a check selected on a different engine", async () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { file: FILE_A, config: CONFIG };
    assert(areRepoPaths(paths));
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const request: NamedEngineRunRequest = {
      ...createRequest({ ...paths, ...roots }),
      bindings: [binding, { ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const report = {
      hits: [],
      nativeExceptions: [],
      measured: [{ check: "leftover-debugging#debug-statement", file: FILE_A }],
      inapplicable: [],
      projection: "none",
      slices: [],
      unprojectedFolders: [],
      misnamedRuleIds: [],
    };
    const runner = {
      ...namedRunner(),
      run: vi.fn<RunnerCall>().mockResolvedValue({ outcome: "ok", value: report }),
    };
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: runner } });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...WALKER_LOCATION,
      installRoot: roots.installRoot,
    });
    assert(engine.outcome === "ok");

    const reported = await engine.value.run(request);

    expect(reported).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "walker",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: {
              kind: "pair-not-requested",
              observed: "measured",
              check: "leftover-debugging#debug-statement",
              file: "src/a.ts",
            },
          },
        ],
      },
    });
  });

  it("refuses a finding outside the requested files", async () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { file: FILE_A, config: CONFIG };
    assert(areRepoPaths(paths));
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const request: NamedEngineRunRequest = {
      ...createRequest({ ...paths, ...roots }),
      bindings: [binding, { ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const runner = {
      ...namedRunner(),
      run: vi.fn().mockResolvedValue({
        outcome: "ok",
        value: {
          ...MEASURED_REPORT,
          hits: [
            {
              check: BINDING.address,
              file: "src/elsewhere.ts",
              anchor: { line: 1, column: 0 },
              snippet: "class Found {}",
            },
          ],
          measured: [],
          inapplicable: [],
        },
      }),
    };
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: runner } });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...WALKER_LOCATION,
      installRoot: roots.installRoot,
    });
    assert(engine.outcome === "ok");

    const reported = await engine.value.run(request);

    expect(reported).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "walker",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: {
              kind: "pair-not-requested",
              observed: "hit",
              check: "leftover-debugging#debug-call",
              file: "src/elsewhere.ts",
            },
          },
        ],
      },
    });
  });

  it("rejects the retired configuration roots failure as invalid runner output", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const request: NamedEngineRunRequest = {
      ...createRequest({
        file: file.value,
        config: config.value,
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
      bindings: [binding, { ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const notReady = {
      outcome: "failed",
      error: {
        kind: "not-ready-yet",
        what: { thing: "eslint-config-roots", paths: ["packages/a"] },
      },
    };
    const runner = { ...namedRunner(), run: vi.fn().mockResolvedValue(notReady) };
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: runner } });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...WALKER_LOCATION,
      installRoot: installRoot.value,
    });
    assert(engine.outcome === "ok");

    const reported = await engine.value.run(request);

    expect(reported).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "walker",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: {
              kind: "output-refused",
              fields: [
                {
                  kind: "field-refused",
                  path: ["error"],
                  refusal: { kind: "wrong-type", type: "array" },
                },
              ],
            },
          },
        ],
      },
    });
  });

  it("reports a rejected runner call as invalid output", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const request: NamedEngineRunRequest = {
      ...createRequest({
        file: file.value,
        config: config.value,
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
      bindings: [binding, { ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const runner = {
      ...namedRunner(),
      run: vi.fn().mockRejectedValue(new Error("engine crashed")),
    };
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: runner } });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...WALKER_LOCATION,
      installRoot: installRoot.value,
    });
    assert(engine.outcome === "ok");

    const reported = await engine.value.run(request);

    expect(reported).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "walker",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: { kind: "call-threw", detail: "engine crashed" },
          },
        ],
      },
    });
  });

  it("projects only the selected engine’s bindings and returns its requested writes", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const request: NamedEngineRunRequest = {
      ...createRequest({
        file: file.value,
        config: config.value,
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
      bindings: [binding, { ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const response = {
      outcome: "ok",
      value: [{ kind: "write", file: CONFIG, text: "export default [];\n" }],
    };
    const project = vi.fn().mockResolvedValue(response);
    const runner = { ...namedRunner(), project };
    const runnerModuleOf = vi
      .fn<RunnerModuleOf>()
      .mockResolvedValue({ outcome: "ok", value: { namedChecksRunner: runner } });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...WALKER_LOCATION,
      installRoot: installRoot.value,
    });
    assert(engine.outcome === "ok");

    const projectedFiles = await engine.value.project(request);

    expect(projectedFiles).toEqual(response);
    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith({
      ...LOCATION,
      installRoot: installRoot.value,
    });
    expect(project).toHaveBeenCalledExactlyOnceWith({
      ...request,
      bindings: [binding],
      readVendoredChanges: READ_VENDORED_CHANGES,
    });
  });

  it("keeps the declared ESLint scope when no check is inapplicable", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const request: NamedEngineRunRequest = {
      ...createRequest({
        file: file.value,
        config: config.value,
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
      bindings: [binding, { ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const observed = {
      projection: "current",
      slices: [],
      measured: [],
      hits: [],
      nativeExceptions: [],
      unprojectedFolders: [],
      misnamedRuleIds: [],
    };
    const run = vi
      .fn<RunnerCall>()
      .mockResolvedValue({ outcome: "ok", value: { ...observed, inapplicable: [] } });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: { namedChecksRunner: { ...namedRunner(), run } },
    });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...LOCATION,
      installRoot: installRoot.value,
      engine: "eslint",
      projectionKind: "ts",
    });
    assert(engine.outcome === "ok");

    const scopedRun = await engine.value.run(request);

    expect(scopedRun).toEqual({
      outcome: "ok",
      value: {
        ...observed,
        engine: "eslint",
        coverableKinds: [],
        coverage: { kind: "scoped", candidateFiles: [FILE_A, CONFIG], inapplicable: [] },
        comparedOutputs: [],
      },
    });
  });

  it("hands the reader of the vendored changes it was loaded with to the walker's run", async () => {
    const absolutePaths = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(absolutePaths));
    const paths = { file: FILE_A, config: CONFIG };
    assert(areRepoPaths(paths));
    const run = vi.fn<RunnerCall>().mockResolvedValue({
      outcome: "ok",
      value: { ...MEASURED_REPORT, measured: [], inapplicable: [] },
    });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: { namedChecksRunner: { ...namedRunner(), run } },
    });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...WALKER_LOCATION,
      installRoot: absolutePaths.installRoot,
    });
    assert(engine.outcome === "ok");
    const request: NamedEngineRunRequest = {
      ...createRequest({ ...absolutePaths, ...paths }),
      bindings: [],
    };

    await engine.value.run(request);

    expect(run).toHaveBeenCalledExactlyOnceWith({
      ...request,
      readVendoredChanges: READ_VENDORED_CHANGES,
    });
  });

  it("takes the walker's hit on a path removed from a vendored folder", async () => {
    const absolutePaths = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(absolutePaths));
    const paths = {
      file: FILE_A,
      config: CONFIG,
      folder: "vendor/acme",
      removed: "vendor/acme/a.ts",
    };
    assert(areRepoPaths(paths));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const hit: CheckHit = {
      check: BINDING.address,
      file: paths.removed,
      anchor: { line: 1, column: 0 },
      snippet: paths.removed,
    };
    const run = vi.fn<RunnerCall>().mockResolvedValue({
      outcome: "ok",
      value: { ...MEASURED_REPORT, hits: [hit], measured: [], inapplicable: [] },
    });
    const engine = await createNamedEnginePort({
      runnerModuleOf: vi.fn<RunnerModuleOf>().mockResolvedValue({
        outcome: "ok",
        value: { namedChecksRunner: { ...namedRunner(), run } },
      }),
    }).load({
      ...LOCATION,
      installRoot: absolutePaths.installRoot,
      readVendoredChanges: vi.fn<() => VendoredChanges>().mockReturnValue({
        measured: "yes",
        folders: [
          {
            folder: paths.folder,
            outsideParty: "acme",
            version: "2.1.0",
            since: "same-version",
            files: [paths.removed],
          },
        ],
      }),
    });
    assert(engine.outcome === "ok");

    const measured = await engine.value.run({
      ...createRequest({ ...absolutePaths, ...paths }),
      bindings: [{ ...BINDING, edition: firstEdition.value, conventions: ["vendored"] }],
    });

    expect(measured).toHaveProperty("value.hits", [{ ...hit, ruleSet: "hone" }]);
  });

  it("leaves the vendored changes unread when no check of the run reads them", async () => {
    const absolutePaths = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(absolutePaths));
    const paths = { file: FILE_A, config: CONFIG };
    assert(areRepoPaths(paths));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const run = vi.fn<RunnerCall>().mockResolvedValue({
      outcome: "ok",
      value: { ...MEASURED_REPORT, measured: [], inapplicable: [] },
    });
    const readVendoredChanges = vi.fn<() => VendoredChanges>();
    const engine = await createNamedEnginePort({
      runnerModuleOf: vi.fn<RunnerModuleOf>().mockResolvedValue({
        outcome: "ok",
        value: { namedChecksRunner: { ...namedRunner(), run } },
      }),
    }).load({ ...LOCATION, installRoot: absolutePaths.installRoot, readVendoredChanges });
    assert(engine.outcome === "ok");

    const measured = await engine.value.run({
      ...createRequest({ ...absolutePaths, ...paths }),
      bindings: [{ ...BINDING, edition: firstEdition.value, conventions: ["generated"] }],
    });

    expect(measured).toHaveProperty("outcome", "ok");
    expect(readVendoredChanges).not.toHaveBeenCalled();
  });

  it("passes the required projection kind only into the named ESLint runner request", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const runRequest = createRequest({
      file: file.value,
      config: config.value,
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
    });
    const request: NamedEngineRunRequest = {
      ...runRequest,
      bindings: [binding, { ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const project = vi.fn<RunnerCall>().mockResolvedValue({ outcome: "ok", value: [] });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: { namedChecksRunner: { ...namedRunner(), project } },
    });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...LOCATION,
      installRoot: installRoot.value,
      engine: "eslint",
      projectionKind: "ts",
    });
    assert(engine.outcome === "ok");

    const projected = await engine.value.project(request);

    expect(projected).toEqual({ outcome: "ok", value: [] });
    expect(runnerModuleOf).toHaveBeenCalledExactlyOnceWith({
      ...LOCATION,
      installRoot: installRoot.value,
      engine: "eslint",
    });
    expect(project).toHaveBeenCalledExactlyOnceWith({
      ...runRequest,
      bindings: [request.bindings[1]],
      projectionKind: "ts",
    });
  });

  it("refuses a projection result that contains no file path", async () => {
    const repoRoot = createAbsoluteRoot(REPO);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL);
    assert(installRoot.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const config = createRepoPath(CONFIG);
    assert(config.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const request: NamedEngineRunRequest = {
      ...createRequest({
        file: file.value,
        config: config.value,
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
      }),
      bindings: [binding, { ...ESLINT_BINDING, edition: firstEdition.value }],
    };
    const project = vi.fn().mockResolvedValue({ outcome: "ok", value: [{ text: "no file" }] });
    const runnerModuleOf = vi.fn<RunnerModuleOf>().mockResolvedValue({
      outcome: "ok",
      value: { namedChecksRunner: { ...namedRunner(), project } },
    });
    const engine = await createNamedEnginePort({ runnerModuleOf }).load({
      ...WALKER_LOCATION,
      installRoot: installRoot.value,
    });
    assert(engine.outcome === "ok");

    const reported = await engine.value.project(request);

    expect(reported).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "walker",
        failures: [
          {
            kind: "runner-invalid-output",
            detail: {
              kind: "output-refused",
              fields: [
                { kind: "field-refused", path: ["value", 0, "kind"], refusal: { kind: "missing" } },
              ],
            },
          },
        ],
      },
    });
  });
});

describe("mapReportToEngineRun", () => {
  it("names the engine, the kinds it covers and the files it ran on beside what the report found", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const file = createRepoPath(FILE_A);
    assert(file.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const requested: NamedEngineRunRequest = {
      repoRoot: repo.value,
      installRoot: install.value,
      ...REQUEST,
      files: [file.value],
      trackedPaths: [file.value],
      uncheckedPaths: [],
      bindings: [],
    };

    const run = mapReportToEngineRun({
      engine: { engine: "eslint", fileScope: "typescript", projectedKinds: ["inline-disable"] },
      requested,
      report: {
        hits: [],
        nativeExceptions: [],
        measured: [],
        inapplicable: [],
        projection: "current",
        projectionFile: projectionFile.value,
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
      },
      vendoredPaths: [],
    });

    expect(run).toStrictEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        measured: [],
        projection: "current-with-file",
        projectionFile: "disciplines.eslint.mjs",
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        engine: "eslint",
        coverableKinds: ["inline-disable"],
        coverage: { kind: "scoped", candidateFiles: ["src/a.ts"], inapplicable: [] },
        comparedOutputs: [],
      },
    });
  });

  it("carries the files whose types were not read into the run, with the rule set of the check they name", () => {
    const roots = { repoRoot: REPO, installRoot: INSTALL };
    assert(areAbsolutePaths(roots));
    const { repoRoot, installRoot } = roots;
    const tsconfig = createRepoPath("web/tsconfig.json");
    assert(tsconfig.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const loose = {
      reason: "options-off",
      check: BINDING.address,
      tsconfig: tsconfig.value,
      options: ["strictNullChecks"],
      files: 3,
    } as const;

    const run = mapReportToEngineRun({
      engine: { engine: "walker", fileScope: "typescript", projectedKinds: [] },
      requested: {
        repoRoot,
        installRoot,
        ...REQUEST,
        files: [],
        trackedPaths: [],
        uncheckedPaths: [],
        bindings: [{ ...BINDING, edition: firstEdition.value }],
      },
      report: {
        hits: [],
        nativeExceptions: [],
        measured: [],
        inapplicable: [],
        projection: "none",
        slices: [],
        unprojectedFolders: [],
        misnamedRuleIds: [],
        withoutTypes: [loose],
      },
      vendoredPaths: [],
    });

    expect(run).toHaveProperty("value.withoutTypes", [{ ...loose, ruleSet: "hone" }]);
  });
});
