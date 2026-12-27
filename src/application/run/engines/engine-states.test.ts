import { assert, describe, expect, it, vi } from "vitest";

import type { Engine } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { RunMeasurement } from "../../../domain/records/measurement/measured-at.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import {
  VENDORED_CHANGES_WITHOUT_BASE,
  type VendoredChanges,
} from "../../../domain/repository/vendored-changes.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { NamedEngineRun } from "../../ports/engine/engine-run.ts";
import {
  engineMeasurementOf,
  engineProblemsOf,
  listUnmeasuredEngines,
  refreshableProjectionOf,
  createRunMeasurements,
} from "./engine-states.ts";

const CAST = "claimed-type#cast-expressions";

const WALKER = "walker" as const;

const ESLINT = "eslint" as const;

const ESLINT_ENGINE: Engine = { name: "eslint" };

const PROJECTION_FILE = "hone.eslint.mjs";

const ESLINT_RUN: NamedEngineRun = {
  engine: ESLINT,
  projection: "current",
  hits: [],
  nativeExceptions: [],
  coverableKinds: [],
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

const WALKER_RUN: NamedEngineRun = { ...ESLINT_RUN, engine: WALKER, projection: "none" };

const createMissingProjection = (projectionFile: RepoPath): NamedEngineRun => ({
  ...ESLINT_RUN,
  projection: "missing",
  projectionFile,
});

const createOutOfDateProjection = (projectionFile: RepoPath): NamedEngineRun => ({
  ...ESLINT_RUN,
  projection: "out-of-date",
  projectionFile,
});

const createNotIncludedProjection = (projectionFile: RepoPath): NamedEngineRun => ({
  ...ESLINT_RUN,
  projection: "not-included",
  projectionFile,
  cause: { kind: "eslint-file-outside-projection" },
});

const TRACKED = "src/a.ts";

describe("listUnmeasuredEngines", () => {
  it("names the engine a run left out of effect because its projection is not written", () => {
    const source = createRepoPath(TRACKED);
    assert(source.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [createMissingProjection(projectionFile.value)],
      tracked: [source.value],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: projectionFile.value,
      },
    ]);
  });

  it("names the engine a run left out of effect because the team's configuration does not include its projection", () => {
    const source = createRepoPath(TRACKED);
    assert(source.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [createNotIncludedProjection(projectionFile.value)],
      tracked: [source.value],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "not-included",
        file: projectionFile.value,
        cause: { kind: "eslint-file-outside-projection" },
      },
    ]);
  });

  it.each([{ projection: "current-with-file" }, { projection: "out-of-date" }] as const)(
    "reports measured-nothing for a run that measured no file when projection is $projection",
    (row) => {
      const source = createRepoPath(TRACKED);
      assert(source.outcome === "ok");
      const projectionFile = createRepoPath(PROJECTION_FILE);
      assert(projectionFile.outcome === "ok");

      const engineUnmeasured = listUnmeasuredEngines({
        runs: [
          {
            ...ESLINT_RUN,
            ...row,
            coverage: { kind: "scoped", candidateFiles: [source.value], inapplicable: [] },
            projectionFile: projectionFile.value,
          },
        ],
        tracked: [source.value],
        selected: [{ address: CAST, engine: ESLINT }],
      });

      expect(engineUnmeasured).toEqual([
        { kind: "engine-not-run", engine: ESLINT_ENGINE, projection: "measured-nothing" },
      ]);
    },
  );

  it("names Oxlint from its run when the projection is missing", () => {
    const source = createRepoPath(TRACKED);
    assert(source.outcome === "ok");
    const projectionFile = createRepoPath("hone.oxlint.json");
    assert(projectionFile.outcome === "ok");

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [{ ...createMissingProjection(projectionFile.value), engine: "oxlint" }],
      tracked: [source.value],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: { name: "oxlint" },
        projection: "missing",
        file: projectionFile.value,
      },
    ]);
  });

  it("names nothing for a run whose projection is current, out of date or not needed", () => {
    const source = createRepoPath(TRACKED);
    assert(source.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [ESLINT_RUN, createOutOfDateProjection(projectionFile.value), WALKER_RUN],
      tracked: [source.value],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([]);
  });
});

describe("listUnmeasuredEngines, an engine that measured nothing", () => {
  const SELECTED: readonly Pick<CheckBinding, "address" | "engine">[] = [
    { address: CAST, engine: ESLINT },
  ];

  const MEASURED_NOTHING = {
    kind: "engine-not-run",
    engine: ESLINT_ENGINE,
    projection: "measured-nothing",
  };

  it("names an engine with selected checks that measured no file under a current or out-of-date projection", () => {
    const source = createRepoPath(TRACKED);
    assert(source.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [ESLINT_RUN, createOutOfDateProjection(projectionFile.value)],
      tracked: [source.value],
      selected: SELECTED,
    });

    expect(engineUnmeasured).toEqual([MEASURED_NOTHING, MEASURED_NOTHING]);
  });

  it("names nothing for an engine with selected checks when the tree holds no TypeScript file to measure", () => {
    const readme = createRepoPath("README.md");
    assert(readme.outcome === "ok");

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [ESLINT_RUN],
      tracked: [readme.value],
      selected: SELECTED,
    });

    expect(engineUnmeasured).toEqual([]);
  });

  it("names nothing when the only TypeScript files are the engine's own projection outputs", () => {
    const root = createRepoPath("hone.eslint.d.mts");
    assert(root.outcome === "ok");
    const nested = createRepoPath("packages/a/hone.eslint.d.mts");
    assert(nested.outcome === "ok");

    const unmeasured = listUnmeasuredEngines({
      runs: [{ ...ESLINT_RUN, comparedOutputs: [root.value, nested.value] }],
      tracked: [root.value, nested.value],
      selected: SELECTED,
    });

    expect(unmeasured).toEqual([]);
  });

  it("names nothing when the only TypeScript files are the engine's own typed projections", () => {
    const root = createRepoPath("hone.eslint.ts");
    assert(root.outcome === "ok");
    const nested = createRepoPath("packages/a/hone.eslint.ts");
    assert(nested.outcome === "ok");

    const unmeasured = listUnmeasuredEngines({
      runs: [{ ...ESLINT_RUN, comparedOutputs: [root.value, nested.value] }],
      tracked: [root.value, nested.value],
      selected: SELECTED,
    });

    expect(unmeasured).toEqual([]);
  });

  it.each(["src/a.ts", "hone.walker.d.mts"] as const)(
    "names an engine that measured nothing when %s is tracked beside its own projection outputs",
    (text) => {
      const output = createRepoPath("hone.eslint.d.mts");
      assert(output.outcome === "ok");
      const file = createRepoPath(text);
      assert(file.outcome === "ok");

      const unmeasured = listUnmeasuredEngines({
        runs: [{ ...ESLINT_RUN, comparedOutputs: [output.value] }],
        tracked: [output.value, file.value],
        selected: SELECTED,
      });

      expect(unmeasured).toEqual([MEASURED_NOTHING]);
    },
  );

  it("names the missing projection and not the engine measuring nothing when both hold", () => {
    const source = createRepoPath(TRACKED);
    assert(source.outcome === "ok");
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [createMissingProjection(projectionFile.value)],
      tracked: [source.value],
      selected: SELECTED,
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: projectionFile.value,
      },
    ]);
  });

  it("names nothing for an engine that measured a file, or one that needs no projection", () => {
    const source = createRepoPath(TRACKED);
    assert(source.outcome === "ok");

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [
        {
          ...ESLINT_RUN,
          measured: [{ check: CAST, file: source.value, ruleSet: "hone" }],
        },
        WALKER_RUN,
      ],
      tracked: [source.value],
      selected: [...SELECTED, { address: CAST, engine: WALKER }],
    });

    expect(engineUnmeasured).toEqual([]);
  });

  it("names the files whose types were not read in place of the engine measuring nothing", () => {
    const source = createRepoPath(TRACKED);
    assert(source.outcome === "ok");

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [{ ...ESLINT_RUN, withoutTypes: [{ reason: "no-tsconfig", file: source.value }] }],
      tracked: [source.value],
      selected: SELECTED,
    });

    expect(engineUnmeasured).toEqual([
      { kind: "types-not-read", engine: ESLINT_ENGINE, reason: "no-tsconfig", file: source.value },
    ]);
  });

  it("names a missing projection beside the files whose types were not read", () => {
    const paths = { source: TRACKED, projectionFile: PROJECTION_FILE };
    assert(areRepoPaths(paths));
    const { source, projectionFile } = paths;

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [
        {
          ...createMissingProjection(projectionFile),
          withoutTypes: [
            {
              reason: "program-failed",
              stop: {
                kind: "oxlint-said",
                said: [{ kind: "parser-text", parser: "oxlint", text: "out of memory" }],
              },
              files: 2,
            },
          ],
        },
      ],
      tracked: [source],
      selected: SELECTED,
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: projectionFile,
      },
      {
        kind: "types-not-read",
        engine: ESLINT_ENGINE,
        reason: "program-failed",
        stop: {
          kind: "oxlint-said",
          said: [{ kind: "parser-text", parser: "oxlint", text: "out of memory" }],
        },
        files: 2,
      },
    ]);
  });

  it("names nothing for an engine with no selected check", () => {
    const source = createRepoPath(TRACKED);
    assert(source.outcome === "ok");

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [ESLINT_RUN],
      tracked: [source.value],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([]);
  });
});

const FILE_A = "src/a.ts";

const FILE_B = "src/b.ts";

const createEslintRun = (
  request: Pick<RunMeasurement, "selected" | "measured">,
): RunMeasurement => ({
  engine: ESLINT,
  generatedReaders: [],
  inapplicable: [],
  ...request,
});

describe("engineMeasurementOf", () => {
  it("says measured-nothing for a run with selected checks that reported no measured pair", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const engineMeasurement = engineMeasurementOf({
      run: createEslintRun({ selected: [CAST], measured: [] }),
      inReach: [fileA.value, fileB.value],
    });

    expect(engineMeasurement).toBe("measured-nothing");
  });

  it("says measured-something for a run that reported a measured pair", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const engineMeasurement = engineMeasurementOf({
      run: createEslintRun({ selected: [CAST], measured: [{ check: CAST, file: fileA.value }] }),
      inReach: [fileA.value, fileB.value],
    });

    expect(engineMeasurement).toBe("measured-something");
  });

  it("says nothing-to-measure for a run with selected checks when no file is in its reach", () => {
    const engineMeasurement = engineMeasurementOf({
      run: createEslintRun({ selected: [CAST], measured: [] }),
      inReach: [],
    });

    expect(engineMeasurement).toBe("nothing-to-measure");
  });

  it("says nothing-selected for a run with no selected check", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const engineMeasurement = engineMeasurementOf({
      run: createEslintRun({ selected: [], measured: [] }),
      inReach: [fileA.value, fileB.value],
    });

    expect(engineMeasurement).toBe("nothing-selected");
  });
});

describe("engineProblemsOf", () => {
  it("turns an obsolete runner output into a problem naming the file", () => {
    const file = createRepoPath("hone.eslint.ts");
    assert(file.outcome === "ok");

    const engineProblems = engineProblemsOf({
      runs: [
        {
          ...ESLINT_RUN,
          slices: [{ state: "left-over", file: file.value }],
        },
      ],
    });

    expect(engineProblems).toEqual([
      { scope: "file", engine: ESLINT_ENGINE, state: "left-over", file: file.value },
    ]);
  });
  it("names the engine whose projection differs from what project writes now", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const engineProblems = engineProblemsOf({
      runs: [createOutOfDateProjection(projectionFile.value)],
    });

    expect(engineProblems).toEqual([
      {
        scope: "projection",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: projectionFile.value,
      },
    ]);
  });

  it("names each package file a run found missing, out of date or not loaded, beside a current root projection", () => {
    const sliceA = createRepoPath("packages/a/hone.eslint.mjs");
    assert(sliceA.outcome === "ok");
    const sliceB = createRepoPath("packages/b/hone.eslint.mjs");
    assert(sliceB.outcome === "ok");
    const sliceC = createRepoPath("packages/c/hone.eslint.mjs");
    assert(sliceC.outcome === "ok");
    const run: NamedEngineRun = {
      ...ESLINT_RUN,
      slices: [
        { file: sliceA.value, state: "missing" },
        { file: sliceB.value, state: "out-of-date" },
        {
          file: sliceC.value,
          state: "unconfigured",
          cause: { kind: "eslint-config-absent" },
        },
      ],
    };

    const engineProblems = engineProblemsOf({ runs: [run] });

    expect(engineProblems).toEqual([
      {
        scope: "slice",
        engine: ESLINT_ENGINE,
        state: "missing",
        file: "packages/a/hone.eslint.mjs",
      },
      {
        scope: "slice",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: "packages/b/hone.eslint.mjs",
      },
      {
        scope: "slice",
        engine: ESLINT_ENGINE,
        state: "unconfigured",
        cause: { kind: "eslint-config-absent" },
        file: "packages/c/hone.eslint.mjs",
      },
    ]);
  });

  it("names the root projection first, then the package files, when both differ", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const slice = createRepoPath("packages/a/hone.eslint.mjs");
    assert(slice.outcome === "ok");
    const run: NamedEngineRun = {
      ...createOutOfDateProjection(projectionFile.value),
      slices: [{ file: slice.value, state: "out-of-date" }],
    };

    const engineProblems = engineProblemsOf({ runs: [run] });

    expect(engineProblems).toEqual([
      {
        scope: "projection",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: projectionFile.value,
      },
      {
        scope: "slice",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: "packages/a/hone.eslint.mjs",
      },
    ]);
  });

  it("names nothing for a projection that is current, missing, not included or not needed", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const engineProblems = engineProblemsOf({
      runs: [
        ESLINT_RUN,
        createMissingProjection(projectionFile.value),
        createNotIncludedProjection(projectionFile.value),
        WALKER_RUN,
      ],
    });

    expect(engineProblems).toEqual([]);
  });
});

describe("refreshableProjectionOf", () => {
  it("requires refreshing when an obsolete projection file is present", () => {
    const file = createRepoPath("hone.eslint.ts");
    assert(file.outcome === "ok");
    const problem = {
      scope: "file",
      engine: ESLINT_ENGINE,
      state: "left-over",
      file: file.value,
    } as const;

    const refreshableProjection = refreshableProjectionOf({ problems: [problem], unmeasured: [] });

    expect(refreshableProjection).toEqual(problem);
  });
  const SLICE = "packages/a/hone.eslint.mjs";

  it("is nothing when there are no problems and nothing unmeasured", () => {
    const refreshableProjection = refreshableProjectionOf({ problems: [], unmeasured: [] });

    expect(refreshableProjection).toBeUndefined();
  });

  it("is nothing for a slice no configuration loads, which project does not repair", () => {
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");

    const refreshableProjection = refreshableProjectionOf({
      problems: [
        {
          scope: "slice",
          engine: ESLINT_ENGINE,
          state: "unconfigured",
          cause: { kind: "eslint-config-absent" },
          file: slice.value,
        },
      ],
      unmeasured: [],
    });

    expect(refreshableProjection).toBeUndefined();
  });

  it("is nothing for an engine that measured nothing or is not included, which project does not repair", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");

    const refreshableProjection = refreshableProjectionOf({
      problems: [],
      unmeasured: [
        { kind: "engine-not-run", engine: ESLINT_ENGINE, projection: "measured-nothing" },
        {
          kind: "engine-not-run",
          engine: ESLINT_ENGINE,
          projection: "not-included",
          file: projectionFile.value,
          cause: { kind: "eslint-file-outside-projection" },
        },
      ],
    });

    expect(refreshableProjection).toBeUndefined();
  });

  it("is the out-of-date root projection", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const problem = {
      scope: "projection",
      engine: ESLINT_ENGINE,
      state: "out-of-date",
      file: projectionFile.value,
    } as const;

    const refreshableProjection = refreshableProjectionOf({ problems: [problem], unmeasured: [] });

    expect(refreshableProjection).toBe(problem);
  });

  it("is the root projection that is not written", () => {
    const projectionFile = createRepoPath(PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const missingRoot = {
      kind: "engine-not-run",
      engine: ESLINT_ENGINE,
      projection: "missing",
      file: projectionFile.value,
    } as const;

    const refreshableProjection = refreshableProjectionOf({
      problems: [],
      unmeasured: [missingRoot],
    });

    expect(refreshableProjection).toBe(missingRoot);
  });

  it.each(["missing", "out-of-date"] as const)("is a slice that is %s", (state) => {
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");
    const problem = { scope: "slice", engine: ESLINT_ENGINE, state, file: slice.value } as const;

    const refreshableProjection = refreshableProjectionOf({
      problems: [
        {
          scope: "slice",
          engine: ESLINT_ENGINE,
          state: "unconfigured",
          cause: { kind: "eslint-config-absent" },
          file: slice.value,
        },
        problem,
      ],
      unmeasured: [],
    });

    expect(refreshableProjection).toBe(problem);
  });
});

describe("createRunMeasurements", () => {
  it("carries the folders with their own hone.config.json and the fixture folders beside the tracked, excluded and generated paths", () => {
    const sourceFile = createRepoPath("src/a.ts");
    assert(sourceFile.outcome === "ok");
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");
    const webFolder = createRepoPath("packages/web");
    assert(webFolder.outcome === "ok");
    const tracked = [sourceFile.value];
    const excluded = [distFolder.value];
    const generated = [{ files: ["src/generated"], outsideParty: "openapi" }];
    const nestedRepositories = [webFolder.value];
    const fixtures = [{ folders: ["."], names: ["__fixtures__"] }] as const;
    const vendored = [{ folder: webFolder.value, outsideParty: "acme", version: "2.1.0" }];

    const measurements = createRunMeasurements({
      runs: [],
      selected: [],
      tracked,
      excluded,
      fixtures,
      vendored,
      generated,
      nestedRepositories,
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
    });

    expect(measurements).toEqual({
      runs: [],
      tracked,
      excluded,
      fixtures,
      vendored,
      generated,
      nestedRepositories,
      vendoredEdits: { readers: [], files: [] },
    });
  });

  it("carries the pairs the run says its checks do not apply to", () => {
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const inapplicable = [{ check: CAST, file: source.value, ruleSet: "hone" } as const];

    const measurements = createRunMeasurements({
      runs: [
        {
          ...WALKER_RUN,
          coverage: { kind: "scoped", candidateFiles: [source.value], inapplicable },
        },
      ],
      selected: [{ address: CAST, engine: WALKER }],
      tracked: [source.value],
      excluded: [],
      fixtures: [],
      vendored: [],
      generated: [],
      nestedRepositories: [],
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
    });

    expect(measurements.runs).toEqual([
      {
        engine: WALKER,
        selected: [CAST],
        generatedReaders: [],
        measured: [],
        inapplicable,
      },
    ]);
  });

  it("names the run's selected checks that read generated", () => {
    const naming = "name-off-its-casing#naming-convention";

    const measurements = createRunMeasurements({
      runs: [ESLINT_RUN, WALKER_RUN],
      selected: [
        { address: naming, engine: ESLINT, conventions: ["generated"] },
        { address: CAST, engine: ESLINT },
        { address: CAST, engine: WALKER, conventions: ["generated"] },
      ],
      tracked: [],
      excluded: [],
      fixtures: [],
      vendored: [],
      generated: [],
      nestedRepositories: [],
      readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
    });

    expect(measurements.runs).toEqual([
      {
        engine: ESLINT,
        selected: [naming, CAST],
        generatedReaders: [naming],
        inapplicable: [],
        measured: [],
      },
      {
        engine: WALKER,
        selected: [CAST],
        generatedReaders: [CAST],
        inapplicable: [],
        measured: [],
      },
    ]);
  });

  it("names the selected checks that read vendored, and the files edited in a folder whose version stayed", () => {
    const paths = {
      kept: "vendor/acme",
      edited: "vendor/acme/client.ts",
      bumped: "vendor/payments",
      replaced: "vendor/payments/sdk.ts",
    };
    assert(areRepoPaths(paths));
    const drift = "edit-inside-vendored-code#vendored-changes";

    const measurements = createRunMeasurements({
      runs: [],
      selected: [
        { address: drift, engine: WALKER, conventions: ["vendored"] },
        { address: CAST, engine: WALKER, conventions: ["generated"] },
      ],
      tracked: [],
      excluded: [],
      fixtures: [],
      vendored: [],
      generated: [],
      nestedRepositories: [],
      readVendoredChanges: () => ({
        measured: "yes",
        folders: [
          {
            folder: paths.kept,
            outsideParty: "acme",
            version: "2.1.0",
            since: "same-version",
            files: [paths.edited],
          },
          {
            folder: paths.bumped,
            outsideParty: "payments",
            version: "4.0.0",
            since: "new-version",
            files: [paths.replaced],
          },
        ],
      }),
    });

    expect(measurements.vendoredEdits).toEqual({ readers: [drift], files: [paths.edited] });
  });

  it("leaves the vendored changes unread when no selected check reads vendored", () => {
    const readVendoredChanges = vi.fn<() => VendoredChanges>();

    createRunMeasurements({
      runs: [],
      selected: [{ address: CAST, engine: WALKER }],
      tracked: [],
      excluded: [],
      fixtures: [],
      vendored: [],
      generated: [],
      nestedRepositories: [],
      readVendoredChanges,
    });

    expect(readVendoredChanges).not.toHaveBeenCalled();
  });
});
