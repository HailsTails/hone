import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import type { Check, Engine } from "../../../domain/language-layer/symptom-catalogue.ts";
import { answeredFilesOf } from "../../../domain/records/answering/answered-files.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { VENDORED_CHANGES_WITHOUT_BASE } from "../../../domain/repository/vendored-changes.ts";
import type { Result } from "../../../domain/result.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import type { CheckBinding, LintCheckBinding } from "../../../domain/runner/check-binding.ts";
import type { ProjectedFile } from "../../../domain/runner/checks-run-report.ts";
import { DEFAULT_CONVENTIONS } from "../../../domain/settings/conventions.ts";
import type { LoadedEngine, NamedEnginePort } from "../../ports/engine/engine-port.ts";
import type {
  EngineCheck,
  NamedEngineRun,
  NamedEngineRunRequest,
} from "../../ports/engine/engine-run.ts";
import type { RunnerInvalid } from "../../ports/engine/runner-location.ts";
import type { ModuleLoaderPort } from "../../ports/host/module-loader-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { NamedSettingsReading } from "../settings/read-settings.ts";
import {
  type NamedEnginesRequest,
  projectNamedEngines,
  runNamedEngines,
} from "./named-engines-run.ts";

const REPO = "/repo";

const INSTALL = "/install";

const SOURCE = "src/a.ts";

const README = "README.md";

const WALKER = "walker" as const;

const ESLINT = "eslint" as const;

const ESLINT_ENGINE: Engine = { name: "eslint" };

const CAST_ENGINE_CHECK: EngineCheck = {
  name: "cast-expressions",
  symptom: { ruleSet: "hone", name: "claimed-type", title: "Claimed type" },
  engines: [ESLINT_ENGINE],
};

const WALKER_BINDING = {
  engine: WALKER,
  address: "claimed-type#cast-expressions",
  ruleSet: "hone",
  anchor: { kind: "file" },
  pieceRoot: "/install/pieces",
  settingValues: {},
  settings: {},
} satisfies Omit<CheckBinding, "edition">;

const ESLINT_BINDING = {
  ...WALKER_BINDING,
  ruleSet: "hone",
  engine: ESLINT,
  checkOptions: { kind: "piece" },
} satisfies Omit<LintCheckBinding, "edition">;

const CONTENT = createRuleContent<Check>({ catalogues: [] });

const createSelectedCheck = (
  binding: CheckBinding,
): NamedSettingsReading["selection"]["selected"][number] => ({
  address: { ruleSet: "hone", check: "claimed-type#cast-expressions" },
  exceptions: "allowed",
  editions: { declared: [binding.edition], default: binding.edition, latest: binding.edition },
  binding,
});

const createSettingsBinding = (request: {
  readonly selected: NamedSettingsReading["selection"]["selected"];
  readonly lookup: NamedSettingsReading["eslintConfigLookup"];
}): NamedSettingsReading => ({
  content: CONTENT,
  available: [],
  selection: {
    selected: request.selected,
    notAdopted: [],
    notRun: [],
    excluded: [],
    eslintConfigRoots: [],
  },
  runSettings: { reportOutput: "full", assessment: { forfeiture: "this-run" } },
  eslintConfigLookup: request.lookup,
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  notes: [],
});

const UNUSED_PATH: Pick<PathPort, "join"> = { join: vi.fn<PathPort["join"]>() };

const MODULES: ModuleLoaderPort = { load: vi.fn<ModuleLoaderPort["load"]>() };

const WALKER_RUN: NamedEngineRun = {
  engine: WALKER,
  hits: [],
  nativeExceptions: [],
  coverableKinds: [],
  projection: "current",
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

const ESLINT_RUN: NamedEngineRun = { ...WALKER_RUN, engine: ESLINT };

const createEngineStub = () => {
  const load = vi.fn<NamedEnginePort["load"]>();
  const runChecks = vi.fn<LoadedEngine["run"]>();
  const projectChecks = vi
    .fn<LoadedEngine["project"]>()
    .mockResolvedValue({ outcome: "ok", value: [] });
  return {
    load,
    runChecks,
    projectChecks,
    port: { load },
    loaded: { run: runChecks, project: projectChecks },
  };
};

const DETECTED: NamedSettingsReading["eslintConfigLookup"] = { lookup: "detected" };

const READ_CHANGED_FILES = () => CHANGED_FILES_WITHOUT_BASE;
const READ_VENDORED_CHANGES = () => VENDORED_CHANGES_WITHOUT_BASE;

const createEnginesRequest = (request: {
  readonly installRoot: AbsolutePath;
  readonly repoRoot: AbsolutePath;
  readonly selected: NamedSettingsReading["selection"]["selected"];
  readonly lookup: NamedSettingsReading["eslintConfigLookup"];
  readonly engine: NamedEnginePort;
}): NamedEnginesRequest => ({
  checks: [CAST_ENGINE_CHECK],
  settings: createSettingsBinding(request),
  answered: [],
  tree: { unchecked: [], tracked: [], declaredConfigRoots: [] },
  repoRoot: request.repoRoot,
  installRoot: request.installRoot,
  moduleExtension: ".ts",
  path: UNUSED_PATH,
  engine: request.engine,
  modules: MODULES,
  readChangedFiles: READ_CHANGED_FILES,
  readVendoredChanges: READ_VENDORED_CHANGES,
});

const ESLINT_RUN_REQUEST = {
  uncheckedPaths: [],
  checks: [CAST_ENGINE_CHECK],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  layers: [],
  generated: [],
  fixtures: DEFAULT_CONVENTIONS.fixtures,
  readChangedFiles: READ_CHANGED_FILES,
} satisfies Omit<
  NamedEngineRunRequest,
  "bindings" | "repoRoot" | "installRoot" | "files" | "trackedPaths" | "answered"
>;

const RUNNER_INVALID: Result<LoadedEngine, RunnerInvalid> = {
  outcome: "failed",
  error: {
    kind: "engine-invalid",
    engine: ESLINT,
    fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "Cannot find module" },
  },
};

describe("runNamedEngines", () => {
  it("runs each engine the selection binds once, loading its engine once", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walker: CheckBinding = { ...WALKER_BINDING, edition: firstEdition.value };
    const eslint: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const walkerRun = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: WALKER_RUN });
    const eslintRun = vi
      .fn<LoadedEngine["run"]>()
      .mockResolvedValue({ outcome: "ok", value: ESLINT_RUN });
    const load = vi
      .fn<NamedEnginePort["load"]>()
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { run: walkerRun, project: async () => ({ outcome: "ok", value: [] }) },
      })
      .mockResolvedValueOnce({
        outcome: "ok",
        value: { run: eslintRun, project: async () => ({ outcome: "ok", value: [] }) },
      });

    const location = {
      installRoot: install.value,
      moduleExtension: ".ts",
      modules: MODULES,
      path: UNUSED_PATH,
    };

    const run = await runNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [
          createSelectedCheck(walker),
          createSelectedCheck(eslint),
          createSelectedCheck(walker),
        ],
        lookup: DETECTED,
        engine: { load },
      }),
    );

    expect(walkerRun).toHaveBeenCalledTimes(1);
    expect(eslintRun).toHaveBeenCalledTimes(1);
    expect({ run, loaded: load.mock.calls }).toEqual({
      run: { outcome: "ok", value: [WALKER_RUN, ESLINT_RUN] },
      loaded: [
        [{ ...location, engine: WALKER, readVendoredChanges: READ_VENDORED_CHANGES }],
        [{ ...location, engine: ESLINT, projectionKind: "mjs" }],
      ],
    });
  });

  it("loads an engine from the install", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslint: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        run: async () => ({ outcome: "ok", value: ESLINT_RUN }),
        project: async () => ({ outcome: "ok", value: [] }),
      },
    });

    await runNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [createSelectedCheck(eslint)],
        lookup: DETECTED,
        engine: { load },
      }),
    );

    expect(load).toHaveBeenCalledExactlyOnceWith({
      engine: ESLINT,
      projectionKind: "mjs",
      installRoot: install.value,
      moduleExtension: ".ts",
      modules: MODULES,
      path: UNUSED_PATH,
    });
  });

  it("loads a walker engine from the install, with no projection kind", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walker: CheckBinding = { ...WALKER_BINDING, edition: firstEdition.value };
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: {
        run: async () => ({ outcome: "ok", value: WALKER_RUN }),
        project: async () => ({ outcome: "ok", value: [] }),
      },
    });

    await runNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [createSelectedCheck(walker)],
        lookup: DETECTED,
        engine: { load },
      }),
    );

    expect(load).toHaveBeenCalledExactlyOnceWith({
      engine: WALKER,
      readVendoredChanges: READ_VENDORED_CHANGES,
      installRoot: install.value,
      moduleExtension: ".ts",
      modules: MODULES,
      path: UNUSED_PATH,
    });
  });

  it("asks the engine to run its checks with the TypeScript files, the tracked paths, the catalogue's checks, the bindings and the files records answer", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const source = createRepoPath(SOURCE);
    assert(source.outcome === "ok");
    const readme = createRepoPath(README);
    assert(readme.outcome === "ok");
    const place = createRepoPath("hone-records/debt/claimed-type.json");
    assert(place.outcome === "ok");
    const eslintRunRequest: NamedEngineRunRequest = {
      ...ESLINT_RUN_REQUEST,
      repoRoot: repo.value,
      installRoot: install.value,
      bindings: [eslintBinding],
      files: [source.value],
      trackedPaths: [source.value, readme.value],
      answered: [{ ruleSet: "hone", symptom: "claimed-type", file: source.value }],
    };
    const engine = createEngineStub();
    engine.load.mockResolvedValueOnce({ outcome: "ok", value: engine.loaded });
    engine.runChecks.mockResolvedValueOnce({ outcome: "ok", value: ESLINT_RUN });
    const request = createEnginesRequest({
      installRoot: install.value,
      repoRoot: repo.value,
      selected: [createSelectedCheck(eslintBinding)],
      lookup: DETECTED,
      engine: engine.port,
    });

    await runNamedEngines({
      ...request,
      answered: answeredFilesOf({
        records: [
          {
            place: { file: place.value, index: 0 },
            record: {
              kind: "debt",
              symptom: { ruleSet: "hone", name: "claimed-type" },
              reach: { reaches: "whole-symptom" },
              file: source.value,
              holding: { held: "stated" },
            },
          },
        ],
      }),
      tree: { unchecked: [], tracked: [source.value, readme.value], declaredConfigRoots: [] },
    });

    expect(engine.runChecks.mock.calls).toEqual([[eslintRunRequest]]);
  });

  it("projects the full request and runs the engine with projected paths removed", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const source = createRepoPath(SOURCE);
    assert(source.outcome === "ok");
    const readme = createRepoPath(README);
    assert(readme.outcome === "ok");
    const file = createRepoPath("hone.eslint.d.mts");
    assert(file.outcome === "ok");
    const eslintRunRequest: NamedEngineRunRequest = {
      ...ESLINT_RUN_REQUEST,
      repoRoot: repo.value,
      installRoot: install.value,
      bindings: [eslintBinding],
      files: [source.value],
      trackedPaths: [source.value, readme.value],
      answered: [],
    };
    const engine = createEngineStub();
    engine.load.mockResolvedValueOnce({ outcome: "ok", value: engine.loaded });
    engine.projectChecks.mockResolvedValueOnce({
      outcome: "ok",
      value: [{ kind: "write", file: file.value, text: "export {};" }],
    });
    engine.runChecks.mockResolvedValueOnce({ outcome: "ok", value: ESLINT_RUN });
    const request = createEnginesRequest({
      installRoot: install.value,
      repoRoot: repo.value,
      selected: [createSelectedCheck(eslintBinding)],
      lookup: DETECTED,
      engine: engine.port,
    });

    const run = await runNamedEngines({
      ...request,
      tree: {
        unchecked: [],
        tracked: [source.value, readme.value, file.value],
        declaredConfigRoots: [],
      },
    });

    expect(run).toEqual({
      outcome: "ok",
      value: [{ ...ESLINT_RUN, comparedOutputs: [file.value] }],
    });
    expect(engine.projectChecks).toHaveBeenCalledExactlyOnceWith({
      ...eslintRunRequest,
      files: [source.value, file.value],
      trackedPaths: [source.value, readme.value, file.value],
      uncheckedPaths: [],
    });
    expect(engine.runChecks).toHaveBeenCalledExactlyOnceWith(eslintRunRequest);
  });

  it("passes the ESLint config lookup the settings declare, and none when the settings leave it to be detected", async () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const eslintRunRequest: NamedEngineRunRequest = {
      ...ESLINT_RUN_REQUEST,
      repoRoot: repo.value,
      installRoot: install.value,
      bindings: [eslintBinding],
      files: [],
      trackedPaths: [],
      answered: [],
    };
    const engine = createEngineStub();
    engine.load.mockResolvedValueOnce({ outcome: "ok", value: engine.loaded });
    engine.runChecks.mockResolvedValueOnce({ outcome: "ok", value: ESLINT_RUN });

    await runNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [createSelectedCheck(eslintBinding)],
        lookup: { lookup: "declared", value: "repository-root" },
        engine: engine.port,
      }),
    );

    expect(engine.runChecks.mock.calls).toEqual([
      [{ ...eslintRunRequest, declaredConfigLookup: "repository-root" }],
    ]);
  });

  it("fails as an invalid runner, naming the engine whose runner cannot be loaded", async () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const engine = createEngineStub();
    engine.load.mockResolvedValueOnce(RUNNER_INVALID);

    const engineRun = await runNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [createSelectedCheck(eslintBinding)],
        lookup: DETECTED,
        engine: engine.port,
      }),
    );

    expect(engineRun).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-invalid",
        engine: ESLINT,
        fault: {
          kind: "module-unloadable",
          path: "/install/runner.ts",
          detail: "Cannot find module",
        },
      },
    });
  });

  it("fails as an engine that failed, naming the engine, when its runner fails", async () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const engine = createEngineStub();
    engine.load.mockResolvedValueOnce({ outcome: "ok", value: engine.loaded });
    engine.runChecks.mockResolvedValueOnce({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: ESLINT,
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "ESLint stopped" } },
        ],
      },
    });

    const engineRun = await runNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [createSelectedCheck(eslintBinding)],
        lookup: DETECTED,
        engine: engine.port,
      }),
    );

    expect(engineRun).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: ESLINT,
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "ESLint stopped" } },
        ],
      },
    });
  });

  it("runs nothing when the selection binds no engine", async () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const engine = createEngineStub();

    const run = await runNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [],
        lookup: DETECTED,
        engine: engine.port,
      }),
    );
    const loaded = engine.load.mock.calls;

    expect({ run, loaded }).toEqual({ run: { outcome: "ok", value: [] }, loaded: [] });
  });
});

describe("projectNamedEngines", () => {
  it("gives the files the checks runner wrote", async () => {
    const file = createRepoPath("hone.eslint.mjs");
    assert(file.outcome === "ok");
    const written: ProjectedFile = {
      kind: "write",
      file: file.value,
      text: "export default [];\n",
    };
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const engine = createEngineStub();
    engine.load.mockResolvedValueOnce({ outcome: "ok", value: engine.loaded });
    engine.projectChecks.mockResolvedValueOnce({ outcome: "ok", value: [written] });

    const projection = await projectNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [createSelectedCheck(eslintBinding)],
        lookup: DETECTED,
        engine: engine.port,
      }),
    );

    expect(projection).toEqual({
      outcome: "ok",
      value: [written],
    });
  });

  it("writes nothing for an engine that projects no file", async () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerBinding: CheckBinding = { ...WALKER_BINDING, edition: firstEdition.value };
    const engine = createEngineStub();
    engine.load.mockResolvedValueOnce({ outcome: "ok", value: engine.loaded });
    engine.projectChecks.mockResolvedValueOnce({ outcome: "ok", value: [] });

    const projection = await projectNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [createSelectedCheck(walkerBinding)],
        lookup: DETECTED,
        engine: engine.port,
      }),
    );

    expect(projection).toEqual({
      outcome: "ok",
      value: [],
    });
  });

  it("writes nothing when the selection binds no engine", async () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const engine = createEngineStub();

    const projected = await projectNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [],
        lookup: DETECTED,
        engine: engine.port,
      }),
    );
    const loaded = engine.load.mock.calls;

    expect({ projected, loaded }).toEqual({ projected: { outcome: "ok", value: [] }, loaded: [] });
  });

  it("fails as an invalid runner, naming the engine whose runner cannot be loaded", async () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const engine = createEngineStub();
    engine.load.mockResolvedValueOnce(RUNNER_INVALID);

    const projection = await projectNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [createSelectedCheck(eslintBinding)],
        lookup: DETECTED,
        engine: engine.port,
      }),
    );

    expect(projection).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-invalid",
        engine: ESLINT,
        fault: {
          kind: "module-unloadable",
          path: "/install/runner.ts",
          detail: "Cannot find module",
        },
      },
    });
  });

  it("fails as an engine that failed, naming the engine, when the checks runner fails", async () => {
    const install = createAbsoluteRoot(INSTALL);
    assert(install.outcome === "ok");
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const engine = createEngineStub();
    engine.load.mockResolvedValueOnce({ outcome: "ok", value: engine.loaded });
    engine.projectChecks.mockResolvedValueOnce({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: ESLINT,
        failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "disk full" } }],
      },
    });

    const projection = await projectNamedEngines(
      createEnginesRequest({
        installRoot: install.value,
        repoRoot: repo.value,
        selected: [createSelectedCheck(eslintBinding)],
        lookup: DETECTED,
        engine: engine.port,
      }),
    );

    expect(projection).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: ESLINT,
        failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "disk full" } }],
      },
    });
  });
});
