import { assert, describe, expect, it, vi } from "vitest";

import { areAbsolutePaths } from "../../../domain/repository/absolute-paths.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { VENDORED_CHANGES_WITHOUT_BASE } from "../../../domain/repository/vendored-changes.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding, LintCheckBinding } from "../../../domain/runner/check-binding.ts";
import type { BoundCheckHit } from "../../../domain/runner/check-observations.ts";
import type { Layer } from "../../../domain/settings/conventions.ts";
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
const READ_VENDORED_CHANGES = () => VENDORED_CHANGES_WITHOUT_BASE;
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
  engine: "walker",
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
  readVendoredChanges: READ_VENDORED_CHANGES,
} satisfies Partial<NamedEnginesRequest>;

const DETECTED_MJS_SETTINGS = {
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  conventions: {
    testFiles: TEST_SUFFIX_FILES,
    layers: [],
    generated: [],
    fixtures: [],
    casing: [],
    vendored: [],
  },
} as const;

const UNDECLARED_RUN_FIELDS = {
  uncheckedPaths: [],
  answered: [],
  declaredConfigRoots: [],
  declaredConfigLookup: undefined,
  testFiles: TEST_SUFFIX_FILES,
  layers: [],
  generated: [],
  fixtures: [],
  readChangedFiles: READ_CHANGED_FILES,
} as const;

const ENGINE_ROOTS = { repo: REPO, install: INSTALL };

describe("mapEnginesRequestToRunRequest", () => {
  it("judges the TypeScript among the tracked files, leaving the config lookup to the engine when none is declared", () => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
    const typescript = createRepoPath(TYPESCRIPT);
    assert(typescript.outcome === "ok");
    const manifest = createRepoPath(MANIFEST);
    assert(manifest.outcome === "ok");

    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { unchecked: [], tracked: [typescript.value, manifest.value], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          testFiles: TEST_SUFFIX_FILES,
          layers: [],
          generated: [],
          fixtures: [],
          casing: [],
          vendored: [],
        },
      },
      checks: [CHECK],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
    });

    expect(mapped).toEqual({
      repoRoot: repo,
      installRoot: install,
      files: [typescript.value],
      trackedPaths: [typescript.value, manifest.value],
      uncheckedPaths: [],
      checks: [CHECK],
      bindings: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      layers: [],
      generated: [],
      fixtures: [],
    });
  });

  it("hands on the declared config lookup", () => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;

    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "declared", value: "nearest-to-file" },
        conventions: {
          testFiles: TEST_SUFFIX_FILES,
          layers: [],
          generated: [],
          fixtures: [],
          casing: [],
          vendored: [],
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
      generated: [],
      fixtures: [],
    });
  });

  it("passes on the tracked files that exclude leaves out", () => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
    const typescript = createRepoPath(TYPESCRIPT);
    assert(typescript.outcome === "ok");
    const proof = createRepoPath("delivery/proof.ts");
    assert(proof.outcome === "ok");

    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { tracked: [typescript.value], unchecked: [proof.value], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          testFiles: TEST_SUFFIX_FILES,
          layers: [],
          generated: [],
          fixtures: [],
          casing: [],
          vendored: [],
        },
      },
      checks: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
    });

    expect(mapped).toEqual({
      repoRoot: repo,
      installRoot: install,
      files: [typescript.value],
      trackedPaths: [typescript.value],
      uncheckedPaths: [proof.value],
      checks: [],
      bindings: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: TEST_SUFFIX_FILES,
      layers: [],
      generated: [],
      fixtures: [],
    });
  });

  it("passes on the selected bindings, the declared test files and config roots, and the read of the changed files", () => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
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
          testFiles,
          layers: [],
          generated: [],
          fixtures: [],
          casing: [],
          vendored: [],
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
      generated: [],
      fixtures: [],
    });
  });

  it("passes on the run that runs the typed checks", () => {
    const roots = ENGINE_ROOTS;
    assert(areAbsolutePaths(roots));
    const { repo, install } = roots;

    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: DETECTED_MJS_SETTINGS.conventions,
      },
      checks: [],
      answered: [],
      typedChecks: "elsewhere",
      readChangedFiles: READ_CHANGED_FILES,
    });

    expect(mapped.typedChecks).toBe("elsewhere");
  });

  it("passes on the declared layers and generated files", () => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
    const domainFolder = createRepoPath("src/domain");
    assert(domainFolder.outcome === "ok");
    const domain: Layer = {
      name: "domain",
      role: "domain",
      folders: [domainFolder.value],
      reaches: [],
    };
    const generated = [{ files: ["src/generated/**"], outsideParty: "openapi" }];

    const mapped = mapEnginesRequestToRunRequest({
      repoRoot: repo,
      installRoot: install,
      tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
      settings: {
        selection: { selected: [] },
        eslintConfigLookup: { lookup: "detected" },
        conventions: {
          testFiles: TEST_SUFFIX_FILES,
          layers: [domain],
          generated,
          fixtures: [{ folders: ["."], names: ["testdata"] }],
          casing: [],
          vendored: [],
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
      generated,
      fixtures: [{ folders: ["."], names: ["testdata"] }],
    });
  });
});

describe("runNamedEngines", () => {
  it.each([
    { row: BINDING, handed: { readVendoredChanges: READ_VENDORED_CHANGES } },
    {
      row: {
        ...BINDING,
        ruleSet: "hone",
        engine: "oxlint",
        checkOptions: { kind: "piece" },
      } as const,
      handed: {},
    },
  ])("loads $row.engine and runs it over the mapped request", async ({ row, handed }) => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
    const typescript = createRepoPath(TYPESCRIPT);
    assert(typescript.outcome === "ok");
    const manifest = createRepoPath(MANIFEST);
    assert(manifest.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...row, edition: firstEdition.value };
    const engine = binding.engine;
    const run = vi.fn<LoadedEngine["run"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: engine,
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
      tree: { unchecked: [], tracked: [typescript.value, manifest.value], declaredConfigRoots: [] },
    });

    expect(load).toHaveBeenCalledExactlyOnceWith({
      ...handed,
      engine,
      installRoot: install,
      moduleExtension: ".ts",
      path: TYPESCRIPT_RUN_INPUTS.path,
      modules: TYPESCRIPT_RUN_INPUTS.modules,
    });
    expect(run).toHaveBeenCalledExactlyOnceWith({
      ...UNDECLARED_RUN_FIELDS,
      repoRoot: repo,
      installRoot: install,
      files: [typescript.value],
      trackedPaths: [typescript.value, manifest.value],
      checks: [CHECK],
      bindings: [binding],
    });
  });

  it("leaves projection outputs unmeasured and keeps tracked writes visible to Walker imports", async () => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
    const repoPaths = {
      typescript: TYPESCRIPT,
      added: "hone.eslint.ts",
      gone: "hone.eslint.d.mts",
    };
    assert(areRepoPaths(repoPaths));
    const { typescript, added, gone } = repoPaths;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const run = vi.fn<LoadedEngine["run"]>().mockResolvedValue({
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "walker",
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

    expect(run.mock.calls).toEqual([[{ ...judged, uncheckedPaths: [added] }], [judged]]);
  });

  it("names on a hit the casing entry that judged it", async () => {
    assert(areAbsolutePaths(ENGINE_ROOTS));
    const { repo, install } = ENGINE_ROOTS;
    const paths = { typescript: TYPESCRIPT };
    assert(areRepoPaths(paths));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const hit: BoundCheckHit = {
      check: "name-off-its-casing#filename-case",
      file: paths.typescript,
      anchor: { line: 1, column: 0 },
      snippet: "x",
      ruleSet: "hone",
    };
    const run: LoadedEngine["run"] = async () => ({
      outcome: "ok",
      value: { ...EMPTY_RUN, hits: [hit] },
    });
    const load: NamedEnginePort["load"] = async () => ({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });

    const runs = await runNamedEngines({
      settings: {
        ...DETECTED_MJS_SETTINGS,
        selection: { selected: [{ binding: { ...BINDING, edition: firstEdition.value } }] },
        conventions: {
          ...DETECTED_MJS_SETTINGS.conventions,
          casing: [{ folders: ["."], files: ["snake_case"] }],
        },
      },
      repoRoot: repo,
      installRoot: install,
      ...TYPESCRIPT_RUN_INPUTS,
      engine: { load },
      tree: { unchecked: [], tracked: [paths.typescript], declaredConfigRoots: [] },
    });

    expect(runs).toEqual({
      outcome: "ok",
      value: [
        {
          ...EMPTY_RUN,
          hits: [{ ...hit, judgedBy: { reach: "files", folder: ".", casings: ["snake_case"] } }],
        },
      ],
    });
  });

  it("names on a hit the test files entry that placed its file", async () => {
    assert(areAbsolutePaths(ENGINE_ROOTS));
    const { repo, install } = ENGINE_ROOTS;
    const paths = { typescript: "web/order.check.ts", web: "web" };
    assert(areRepoPaths(paths));
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const hit: BoundCheckHit = {
      check: BINDING.address,
      file: paths.typescript,
      anchor: { line: 1, column: 0 },
      snippet: "x",
      ruleSet: BINDING.ruleSet,
    };
    const names = {
      suffixes: ["check"],
      folders: ["suites"],
      integrationSuffixes: ["slow"],
    } as const;
    const run: LoadedEngine["run"] = async () => ({
      outcome: "ok",
      value: { ...EMPTY_RUN, hits: [hit] },
    });
    const load: NamedEnginePort["load"] = async () => ({
      outcome: "ok",
      value: { run, project: async () => ({ outcome: "ok", value: [] }) },
    });

    const runs = await runNamedEngines({
      settings: {
        ...DETECTED_MJS_SETTINGS,
        selection: {
          selected: [
            { binding: { ...BINDING, edition: firstEdition.value, conventions: ["testFiles"] } },
          ],
        },
        conventions: {
          ...DETECTED_MJS_SETTINGS.conventions,
          testFiles: { ...TEST_SUFFIX_FILES, inFolders: [{ within: paths.web, ...names }] },
        },
      },
      repoRoot: repo,
      installRoot: install,
      ...TYPESCRIPT_RUN_INPUTS,
      engine: { load },
      tree: { unchecked: [], tracked: [paths.typescript], declaredConfigRoots: [] },
    });

    expect(runs).toEqual({
      outcome: "ok",
      value: [
        {
          ...EMPTY_RUN,
          hits: [{ ...hit, judgedBy: { reach: "test-files", names: { within: "web", ...names } } }],
        },
      ],
    });
  });

  it("returns a failed projection without running any engine", async () => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
    const typescript = createRepoPath(TYPESCRIPT);
    assert(typescript.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding: CheckBinding = { ...BINDING, edition: firstEdition.value };
    const failure: Awaited<ReturnType<LoadedEngine["project"]>> = {
      outcome: "failed",
      error: {
        kind: "engine-failed",
        engine: "walker",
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
          testFiles: { suffixes: ["spec"], folders: [], integrationSuffixes: ["integration"] },
          layers: [],
          generated: [],
          fixtures: [],
          casing: [],
          vendored: [],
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
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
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
          testFiles: {
            suffixes: ["spec"],
            folders: ["__tests__"],
            integrationSuffixes: ["integration"],
          },
          layers: [],
          generated: [],
          fixtures: [],
          casing: [],
          vendored: [],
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
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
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
          testFiles: TEST_SUFFIX_FILES,
          layers: [],
          generated: [{ files: ["src/**"], outsideParty: "openapi" }],
          fixtures: [],
          casing: [],
          vendored: [],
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
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
    const typescript = createRepoPath(TYPESCRIPT);
    assert(typescript.outcome === "ok");
    const projectionWritten = createRepoPath(PROJECTION);
    assert(projectionWritten.outcome === "ok");
    const unapplied = createRepoPath("packages/a");
    assert(unapplied.outcome === "ok");
    const eslintReport: NamedEngineRun = {
      ...EMPTY_RUN,
      engine: "eslint",
      projection: "current",
    };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding: CheckBinding = { ...ESLINT_BINDING, edition: firstEdition.value };
    const loaded: LoadedEngine = {
      run: vi.fn<LoadedEngine["run"]>(),
      project: async () => ({
        outcome: "ok",
        value: [{ kind: "write", file: projectionWritten.value, text: "export {};" }],
      }),
    };
    const runEngine = vi.fn<RunLoadedEngine>().mockResolvedValue({
      outcome: "ok",
      value: { report: eslintReport, unappliedSlices: [unapplied.value] },
    });

    const measured = await runProjectedEngines({
      settings: { ...DETECTED_MJS_SETTINGS, selection: { selected: [{ binding: eslintBinding }] } },
      repoRoot: repo,
      installRoot: install,
      ...TYPESCRIPT_RUN_INPUTS,
      engine: {
        load: vi.fn<NamedEnginePort["load"]>().mockResolvedValue({ outcome: "ok", value: loaded }),
      },
      tree: {
        unchecked: [],
        tracked: [typescript.value, projectionWritten.value],
        declaredConfigRoots: [],
      },
      runEngine,
    });

    expect(measured).toEqual({
      outcome: "ok",
      value: [
        {
          report: { ...eslintReport, comparedOutputs: [projectionWritten.value] },
          unappliedSlices: [unapplied.value],
        },
      ],
    });
  });

  it("hands each loaded engine the run without the projection's outputs", async () => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
    const repoPaths = { typescript: TYPESCRIPT, projectionWritten: PROJECTION };
    assert(areRepoPaths(repoPaths));
    const { typescript, projectionWritten } = repoPaths;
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
      tree: {
        unchecked: [],
        tracked: [typescript, projectionWritten],
        declaredConfigRoots: [],
      },
      runEngine,
    });

    expect(runEngine).toHaveBeenCalledExactlyOnceWith({
      name: "eslint",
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
        generated: [],
        fixtures: [],
      },
    });
  });
});

describe("projectNamedEngines", () => {
  it("writes the projection for the same sources judged after another engine emits declarations", async () => {
    const roots = ENGINE_ROOTS;
    assert(areAbsolutePaths(roots));
    const paths = {
      source: TYPESCRIPT,
      declaration: "types/output.d.mts",
      config: "projected.json",
    };
    assert(areRepoPaths(paths));
    const { source, declaration, config } = paths;
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const eslint: CheckBinding = { ...ESLINT_BINDING, edition: edition.value };
    const oxlint: CheckBinding = { ...ESLINT_BINDING, engine: "oxlint", edition: edition.value };
    const run = vi.fn<LoadedEngine["run"]>();
    const emit: LoadedEngine["project"] = async () => ({
      outcome: "ok",
      value: [{ kind: "write", file: declaration, text: "export {};" }],
    });
    const list = vi
      .fn<LoadedEngine["project"]>()
      .mockResolvedValueOnce({ outcome: "ok", value: [] })
      .mockResolvedValue({
        outcome: "ok",
        value: [{ kind: "write", file: config, text: "source projection" }],
      });
    const load = vi
      .fn<NamedEnginePort["load"]>()
      .mockResolvedValueOnce({ outcome: "ok", value: { run, project: list } })
      .mockResolvedValueOnce({ outcome: "ok", value: { run, project: emit } });

    const projection = await projectNamedEngines({
      ...TYPESCRIPT_RUN_INPUTS,
      repoRoot: roots.repo,
      installRoot: roots.install,
      settings: {
        ...DETECTED_MJS_SETTINGS,
        selection: { selected: [{ binding: oxlint }, { binding: eslint }] },
      },
      engine: { load },
      tree: { tracked: [source, declaration], unchecked: [], declaredConfigRoots: [] },
    });

    const last = list.mock.lastCall;
    assert.isDefined(last);
    const [request] = last;
    expect(request.files).toEqual([source]);
    expect(projection).toEqual({
      outcome: "ok",
      value: [
        { kind: "write", file: config, text: "source projection" },
        { kind: "write", file: declaration, text: "export {};" },
      ],
    });
  });

  it("projects each engine with the changed files and the vendored changes unavailable, since a projection compares against no base revision", async () => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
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
          layers: [],
          generated: [],
          fixtures: [],
          casing: [],
          vendored: [],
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
    const [requestCall] = project.mock.calls;
    assert.isDefined(requestCall);
    const [request] = requestCall;
    const changed = request.readChangedFiles();
    const [loadCall] = load.mock.calls;
    assert.isDefined(loadCall);
    const [location] = loadCall;
    assert(location.engine === "walker");
    const vendored = location.readVendoredChanges();

    const unavailable = { measured: "no", base: { state: "not-given" } };
    expect({ changed, vendored }).toEqual({ changed: unavailable, vendored: unavailable });
  });
});

describe("runLoadedEngine", () => {
  it("measures the engine's run with no unapplied slices", async () => {
    const absolutePaths = ENGINE_ROOTS;
    assert(areAbsolutePaths(absolutePaths));
    const { repo, install } = absolutePaths;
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
          layers: [],
          generated: [],
          fixtures: [],
          casing: [],
          vendored: [],
        },
      },
      checks: [],
      answered: [],
      readChangedFiles: READ_CHANGED_FILES,
    });

    const measured = await runLoadedEngine({ name: "walker", engine, run });

    expect(measured).toEqual({ outcome: "ok", value: { report: EMPTY_RUN, unappliedSlices: [] } });
  });
});
