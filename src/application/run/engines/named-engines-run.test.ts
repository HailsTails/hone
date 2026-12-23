import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import type { CheckBinding, LintCheckBinding } from "../../../domain/runner/check-binding.ts";
import type { Context, Layer } from "../../../domain/settings/conventions.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { TestFiles } from "../../../domain/settings/test-files.ts";
import type { LoadedEngine, NamedEnginePort } from "../../ports/engine/engine-port.ts";
import type { EngineCheck, NamedEngineRun } from "../../ports/engine/engine-run.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import {
  mapEnginesRequestToRunRequest,
  type NamedEnginesRequest,
  projectNamedEngines,
  type RunLoadedEngine,
  runLoadedEngine,
  runNamedEngines,
  runProjectedEngines,
} from "./named-engines-run.ts";

const REPO = "/repo";
const INSTALL = "/install";
const TYPESCRIPT = "src/source.ts";
const MANIFEST = "package.json";
const PROJECTION = "hone.eslint.mjs";

const CHECK: EngineCheck = {
  name: "named-check",
  symptom: { ruleSet: TOOL_RULE_SET, name: "held-value", title: "Held value" },
  engines: [{ name: "walker" }],
};
const BINDING = {
  address: "held-value#named-check",
  ruleSet: TOOL_RULE_SET,
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/held-value/named-check",
  settings: { module: "named-check.ts" },
  settingValues: {},
} satisfies Omit<CheckBinding, "edition">;
const READ_CHANGED_FILES = () => CHANGED_FILES_WITHOUT_BASE;
const TEST_SUFFIX_FILES: TestFiles = {
  suffixes: ["test"],
  folders: [],
  integrationSuffixes: ["integration"],
};

const ESLINT_BINDING = {
  ...BINDING,
  ruleSet: "hone",
  engine: "eslint",
  checkOptions: { kind: "piece" },
} satisfies Omit<LintCheckBinding, "edition">;
const EMPTY_RUN: NamedEngineRun = {
  mechanism: "walker",
  coverableKinds: [],
  projection: "none",
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
  hits: [],
  nativeExceptions: [],
  measured: [],
};

const TYPESCRIPT_RUN_INPUTS = {
  moduleExtension: ".ts",
  path: { join: vi.fn<PathPort["join"]>() },
  modules: { load: vi.fn() },
  checks: [CHECK],
  answered: [],
  readChangedFiles: READ_CHANGED_FILES,
} satisfies Partial<NamedEnginesRequest>;

const DETECTED_MJS_SETTINGS = {
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  conventions: {
    testFiles: TEST_SUFFIX_FILES,
    layers: [],
    contexts: [],
    generated: [],
    fixtures: [],
  },
} as const;

const UNDECLARED_RUN_FIELDS = {
  uncheckedPaths: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: TEST_SUFFIX_FILES,
  layers: [],
  contexts: [],
  generated: [],
  fixtures: [],
  readChangedFiles: READ_CHANGED_FILES,
} as const;

describe("mapEnginesRequestToRunRequest", () => {
  it("judges the TypeScript among the tracked files, leaving the config lookup to the engine when none is declared", () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const paths = everyOk({ entries: [TYPESCRIPT, MANIFEST] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [typescript, manifest] = paths.value;

    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { unchecked: [], tracked: [typescript, manifest], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          testFiles: TEST_SUFFIX_FILES,
          contexts: [],
          layers: [],
          generated: [],
          fixtures: [],
        },
      },
      checks: [CHECK],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
    });

    expect(mapped).toEqual({
      repoRoot: repo,
      installRoot: install,
      files: [typescript],
      trackedPaths: [typescript, manifest],
      uncheckedPaths: [],
      checks: [CHECK],
      bindings: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      contexts: [],
      generated: [],
      fixtures: [],
    });
  });

  it("hands on the declared config lookup", () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;

    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "declared", value: "nearest-to-file" },
        conventions: {
          testFiles: TEST_SUFFIX_FILES,
          contexts: [],
          layers: [],
          generated: [],
          fixtures: [],
        },
      },
      checks: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
    });

    expect(mapped).toEqual({
      repoRoot: repo,
      installRoot: install,
      files: [],
      trackedPaths: [],
      uncheckedPaths: [],
      checks: [],
      bindings: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
      declaredConfigRoots: [],
      declaredConfigLookup: "nearest-to-file",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      contexts: [],
      generated: [],
      fixtures: [],
    });
  });

  it("passes on the tracked files that exclude leaves out", () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const paths = everyOk({
      entries: [TYPESCRIPT, "delivery/proof.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [typescript, proof] = paths.value;

    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { tracked: [typescript], unchecked: [proof], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          testFiles: TEST_SUFFIX_FILES,
          contexts: [],
          layers: [],
          generated: [],
          fixtures: [],
        },
      },
      checks: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
    });

    expect(mapped).toEqual({
      repoRoot: repo,
      installRoot: install,
      files: [typescript],
      trackedPaths: [typescript],
      uncheckedPaths: [proof],
      checks: [],
      bindings: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: TEST_SUFFIX_FILES,
      layers: [],
      contexts: [],
      generated: [],
      fixtures: [],
    });
  });

  it("passes on the selected bindings, the declared test files and config roots, and the read of the changed files", () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const testFiles: TestFiles = {
      suffixes: ["spec"],
      folders: ["__tests__"],
      integrationSuffixes: ["integration"],
    };
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const appRoot = createRepoPath("packages/app");
    assert(appRoot.outcome === "ok");

    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [appRoot.value] },
      settings: {
        selection: { selected: [{ binding }] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          contexts: [],
          testFiles,
          layers: [],
          generated: [],
          fixtures: [],
        },
      },
      checks: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
    });

    expect(mapped).toEqual({
      repoRoot: repo,
      installRoot: install,
      files: [],
      trackedPaths: [],
      uncheckedPaths: [],
      checks: [],
      bindings: [binding],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
      declaredConfigRoots: [appRoot.value],
      declaredConfigLookup: undefined,
      testFiles,
      layers: [],
      contexts: [],
      generated: [],
      fixtures: [],
    });
  });

  it("passes on the declared layers, contexts and generated files", () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const domain: Layer = {
      name: "domain",
      role: "domain",
      folders: [domainFolder.value],
      reaches: [],
    };
    const ordering: Context = { name: "ordering", folders: [domainFolder.value], reaches: [] };
    const generated = [{ files: ["src/generated/**"], outsideParty: "openapi" }];

    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          contexts: [ordering],
          testFiles: TEST_SUFFIX_FILES,
          layers: [domain],
          generated,
          fixtures: ["testdata"],
        },
      },
      checks: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
    });

    expect(mapped).toEqual({
      repoRoot: repo,
      installRoot: install,
      files: [],
      trackedPaths: [],
      uncheckedPaths: [],
      checks: [],
      bindings: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: TEST_SUFFIX_FILES,
      layers: [domain],
      contexts: [ordering],
      generated,
      fixtures: ["testdata"],
    });
  });
});

describe("runNamedEngines", () => {
  it.each([
    BINDING,
    { ...BINDING, ruleSet: "hone", engine: "oxlint", checkOptions: { kind: "piece" } } as const,
  ])("loads $engine and runs it over the mapped request", async (row) => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const paths = everyOk({ entries: [TYPESCRIPT, MANIFEST] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [typescript, manifest] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...row, edition: firstEdition.value };
    const mechanism = binding.engine;
    const run = vi.fn<LoadedEngine["run"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism,
        failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "stopped" } }],
      },
    });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });

    await runNamedEngines({
      settings: { ...DETECTED_MJS_SETTINGS, selection: { selected: [{ binding }] } },
      repoRoot: repo,
      installRoot: install,
      ...TYPESCRIPT_RUN_INPUTS,
      engine: { load },
      tree: { unchecked: [], tracked: [typescript, manifest], declaredConfigRoots: [] },
    });

    expect(load).toHaveBeenCalledExactlyOnceWith({
      mechanism,
      installRoot: install,
      moduleExtension: ".ts",
      path: TYPESCRIPT_RUN_INPUTS.path,
      modules: TYPESCRIPT_RUN_INPUTS.modules,
    });
    expect(run).toHaveBeenCalledExactlyOnceWith({
      ...UNDECLARED_RUN_FIELDS,
      repoRoot: repo,
      installRoot: install,
      files: [typescript],
      trackedPaths: [typescript, manifest],
      checks: [CHECK],
      bindings: [binding],
    });
  });

  it("omits the paths every engine writes or removes from all runs", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const paths = everyOk({
      entries: [TYPESCRIPT, "hone.eslint.ts", "hone.eslint.d.mts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [typescript, added, gone] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const run = vi.fn<LoadedEngine["run"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "walker",
        failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "stopped" } }],
      },
    });
    const idle: LoadedEngine["project"] = async () => ({ outcome: "ok", value: [] });
    const writing: LoadedEngine["project"] = async () => ({
      outcome: "ok",
      value: [
        { kind: "write", file: added, text: "export {};" },
        { kind: "remove", file: gone },
      ],
    });
    const load = vi
      .fn<NamedEnginePort["load"]>()
      .mockResolvedValueOnce({ outcome: "ok", value: { run, project: idle } })
      .mockResolvedValueOnce({ outcome: "ok", value: { run, project: writing } });

    const judged = {
      ...UNDECLARED_RUN_FIELDS,
      repoRoot: repo,
      installRoot: install,
      files: [typescript],
      trackedPaths: [typescript],
      checks: [CHECK],
      bindings: [binding, eslintBinding],
    };

    await runNamedEngines({
      settings: {
        ...DETECTED_MJS_SETTINGS,
        selection: { selected: [{ binding }, { binding: eslintBinding }] },
      },
      repoRoot: repo,
      installRoot: install,
      ...TYPESCRIPT_RUN_INPUTS,
      engine: { load },
      tree: { unchecked: [], tracked: [typescript, added, gone], declaredConfigRoots: [] },
    });

    expect(run.mock.calls).toEqual([[judged], [judged]]);
  });

  it("returns a failed projection without running any engine", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const typescript = createRepoPath(TYPESCRIPT);
    assert(typescript.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const failure: Awaited<ReturnType<LoadedEngine["project"]>> = {
      outcome: "failed",
      error: {
        kind: "runner-failed",
        mechanism: "walker",
        failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "stopped" } }],
      },
    };
    const run = vi.fn<LoadedEngine["run"]>();
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: vi.fn<LoadedEngine["project"]>().mockResolvedValue(failure) },
    });

    const outcome = await runNamedEngines({
      settings: {
        selection: { selected: [{ binding }] },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "mjs",
        conventions: {
          contexts: [],
          testFiles: { suffixes: ["spec"], folders: [], integrationSuffixes: ["integration"] },
          layers: [],
          generated: [],
          fixtures: [],
        },
      },
      repoRoot: repo,
      installRoot: install,
      ...TYPESCRIPT_RUN_INPUTS,
      engine: { load },
      tree: { tracked: [typescript.value], unchecked: [], declaredConfigRoots: [] },
    });

    expect(outcome).toEqual(failure);
    expect(run).not.toHaveBeenCalled();
  });

  it("gives back each engine's run", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const typescript = createRepoPath(TYPESCRIPT);
    assert(typescript.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const measured: NamedEngineRun = {
      ...EMPTY_RUN,
      measured: [
        { check: "held-value#named-check", file: typescript.value, ruleSet: TOOL_RULE_SET },
      ],
    };
    const run = vi.fn<LoadedEngine["run"]>().mockResolvedValue({ outcome: "ok", value: measured });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });

    const report = await runNamedEngines({
      settings: {
        selection: { selected: [{ binding }] },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "mjs",
        conventions: {
          contexts: [],
          testFiles: {
            suffixes: ["spec"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
          layers: [],
          generated: [],
          fixtures: [],
        },
      },
      repoRoot: repo,
      installRoot: install,
      ...TYPESCRIPT_RUN_INPUTS,
      engine: { load },
      tree: { tracked: [typescript.value], unchecked: [], declaredConfigRoots: [] },
    });

    expect(report).toEqual({ outcome: "ok", value: [measured] });
  });

  it("leaves a generated file out of each check that reads generated", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const typescript = createRepoPath(TYPESCRIPT);
    assert(typescript.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = {
      ...BINDING,
      conventions: ["generated"],
      edition: firstEdition.value,
    };
    const measured: NamedEngineRun = {
      ...EMPTY_RUN,
      measured: [
        { check: "held-value#named-check", file: typescript.value, ruleSet: TOOL_RULE_SET },
      ],
    };
    const run = vi.fn<LoadedEngine["run"]>().mockResolvedValue({ outcome: "ok", value: measured });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });

    const report = await runNamedEngines({
      settings: {
        selection: { selected: [{ binding }] },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "mjs",
        conventions: {
          contexts: [],
          testFiles: TEST_SUFFIX_FILES,
          layers: [],
          generated: [{ files: ["src/**"], outsideParty: "openapi" }],
          fixtures: [],
        },
      },
      repoRoot: repo,
      installRoot: install,
      ...TYPESCRIPT_RUN_INPUTS,
      engine: { load },
      tree: { tracked: [typescript.value], unchecked: [], declaredConfigRoots: [] },
    });

    expect(report).toEqual({
      outcome: "ok",
      value: [
        {
          ...EMPTY_RUN,
          coverage: {
            kind: "scoped",
            candidateFiles: [],
            inapplicable: [
              { check: "held-value#named-check", file: typescript.value, ruleSet: TOOL_RULE_SET },
            ],
          },
        },
      ],
    });
  });
});

describe("runProjectedEngines", () => {
  it("stamps the projection's outputs on each loaded engine's measurement", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const paths = everyOk({
      entries: [TYPESCRIPT, PROJECTION, "packages/a"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [typescript, projectionWritten, unapplied] = paths.value;
    const eslintReport: NamedEngineRun = {
      ...EMPTY_RUN,
      mechanism: "eslint",
      projection: "current",
    };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const loaded: LoadedEngine = {
      run: vi.fn<LoadedEngine["run"]>(),
      project: async () => ({
        outcome: "ok",
        value: [{ kind: "write", file: projectionWritten, text: "export {};" }],
      }),
    };
    const runEngine = vi.fn<RunLoadedEngine>().mockResolvedValue({
      outcome: "ok",
      value: { report: eslintReport, unappliedSlices: [unapplied] },
    });

    const measured = await runProjectedEngines({
      settings: { ...DETECTED_MJS_SETTINGS, selection: { selected: [{ binding: eslintBinding }] } },
      repoRoot: repo,
      installRoot: install,
      ...TYPESCRIPT_RUN_INPUTS,
      engine: {
        load: vi.fn<NamedEnginePort["load"]>().mockResolvedValue({ outcome: "ok", value: loaded }),
      },
      tree: { unchecked: [], tracked: [typescript, projectionWritten], declaredConfigRoots: [] },
      runEngine,
    });

    expect(measured).toEqual({
      outcome: "ok",
      value: [
        {
          report: { ...eslintReport, comparedOutputs: [projectionWritten] },
          unappliedSlices: [unapplied],
        },
      ],
    });
  });

  it("hands each loaded engine the run without the projection's outputs", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const paths = everyOk({ entries: [TYPESCRIPT, PROJECTION] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [typescript, projectionWritten] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const loaded: LoadedEngine = {
      run: vi.fn<LoadedEngine["run"]>(),
      project: async () => ({
        outcome: "ok",
        value: [{ kind: "write", file: projectionWritten, text: "export {};" }],
      }),
    };
    const runEngine = vi.fn<RunLoadedEngine>().mockResolvedValue({
      outcome: "ok",
      value: { report: EMPTY_RUN, unappliedSlices: [] },
    });

    await runProjectedEngines({
      settings: { ...DETECTED_MJS_SETTINGS, selection: { selected: [{ binding: eslintBinding }] } },
      repoRoot: repo,
      installRoot: install,
      ...TYPESCRIPT_RUN_INPUTS,
      engine: { load: async () => ({ outcome: "ok", value: loaded }) },
      tree: { unchecked: [], tracked: [typescript, projectionWritten], declaredConfigRoots: [] },
      runEngine,
    });

    expect(runEngine).toHaveBeenCalledExactlyOnceWith({
      mechanism: "eslint",
      engine: loaded,
      run: {
        repoRoot: repo,
        installRoot: install,
        files: [typescript],
        trackedPaths: [typescript],
        uncheckedPaths: [],
        checks: [CHECK],
        bindings: [eslintBinding],
        answered: [],
        readChangedFiles: READ_CHANGED_FILES,
        declaredConfigRoots: [],
        declaredConfigLookup: undefined,
        testFiles: TEST_SUFFIX_FILES,
        layers: [],
        contexts: [],
        generated: [],
        fixtures: [],
      },
    });
  });
});

describe("projectNamedEngines", () => {
  it("projects each engine with the changed files unavailable, since a projection compares against no base revision", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const typescript = createRepoPath(TYPESCRIPT);
    assert(typescript.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const project = vi
      .fn<LoadedEngine["project"]>()
      .mockResolvedValue({ outcome: "ok", value: [] });
    const load = vi.fn<NamedEnginePort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { run: vi.fn<LoadedEngine["run"]>(), project },
    });

    await projectNamedEngines({
      settings: {
        selection: { selected: [{ binding }] },
        eslintConfigLookup: { lookup: "detected" },
        eslintProjectionKind: "mjs",
        conventions: {
          testFiles: TEST_SUFFIX_FILES,
          contexts: [],
          layers: [],
          generated: [],
          fixtures: [],
        },
      },
      repoRoot: repo,
      installRoot: install,
      moduleExtension: ".ts",
      path: { join: vi.fn<PathPort["join"]>() },
      modules: { load: vi.fn() },
      checks: [CHECK],
      answered: [],
      engine: { load },
      tree: { unchecked: [], tracked: [typescript.value], declaredConfigRoots: [] },
    });
    const [[request]] = project.mock.calls;
    const changed = request.readChangedFiles();

    expect(changed).toEqual({ measured: "no", base: { state: "not-given" } });
  });
});

describe("runLoadedEngine", () => {
  it("measures the engine's run with no unapplied slices", async () => {
    const roots = everyOk({ entries: [REPO, INSTALL] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repo, install] = roots.value;
    const typescript = createRepoPath(TYPESCRIPT);
    assert(typescript.outcome === "ok");
    const engine: LoadedEngine = {
      run: vi.fn<LoadedEngine["run"]>().mockResolvedValue({ outcome: "ok", value: EMPTY_RUN }),
      project: vi.fn<LoadedEngine["project"]>(),
    };
    const run = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { tracked: [typescript.value], unchecked: [], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          testFiles: TEST_SUFFIX_FILES,
          contexts: [],
          layers: [],
          generated: [],
          fixtures: [],
        },
      },
      checks: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
    });

    const measured = await runLoadedEngine({ mechanism: "walker", engine, run });

    expect(measured).toEqual({ outcome: "ok", value: { report: EMPTY_RUN, unappliedSlices: [] } });
  });
});
