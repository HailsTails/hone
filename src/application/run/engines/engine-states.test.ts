import { assert, describe, expect, it } from "vitest";

import type { Engine } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { RunMeasurement } from "../../../domain/records/measurement/measured-at.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { NamedEngineRun } from "../../ports/engine/engine-run.ts";
import {
  engineMeasurementOf,
  engineProblemsOf,
  listUnmeasuredEngines,
  refreshableProjectionOf,
  createRunMeasurements,
} from "./engine-states.ts";

const CAST = "claimed-type#cast-expressions";

const AUDIT = "walker" as const;

const ESLINT = "eslint" as const;

const ESLINT_ENGINE: Engine = { name: "eslint" };

const PROJECTION_FILE = "hone.eslint.mjs";

const ESLINT_RUN: NamedEngineRun = {
  mechanism: ESLINT,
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

const WALKER_RUN: NamedEngineRun = { ...ESLINT_RUN, mechanism: AUDIT, projection: "none" };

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
  recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
});

const TRACKED = "src/a.ts";

describe("listUnmeasuredEngines", () => {
  it("names the engine a run left out of effect because its projection is not written", () => {
    const paths = everyOk({
      entries: [TRACKED, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, projectionFile] = paths.value;

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [createMissingProjection(projectionFile)],
      tracked: [source],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: projectionFile,
      },
    ]);
  });

  it("names the engine a run left out of effect because the team's configuration does not include its projection", () => {
    const paths = everyOk({
      entries: [TRACKED, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, projectionFile] = paths.value;

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [createNotIncludedProjection(projectionFile)],
      tracked: [source],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "not-included",
        file: projectionFile,
        recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
      },
    ]);
  });

  it.each([{ projection: "current-with-file" }, { projection: "out-of-date" }] as const)(
    "reports measured-nothing for a run that measured no file when projection is $projection",
    (row) => {
      const paths = everyOk({
        entries: [TRACKED, PROJECTION_FILE] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [source, projectionFile] = paths.value;

      const engineUnmeasured = listUnmeasuredEngines({
        runs: [
          {
            ...ESLINT_RUN,
            ...row,
            coverage: { kind: "scoped", candidateFiles: [source], inapplicable: [] },
            projectionFile,
          },
        ],
        tracked: [source],
        selected: [{ address: CAST, engine: ESLINT }],
      });

      expect(engineUnmeasured).toEqual([
        { kind: "engine-not-run", engine: ESLINT_ENGINE, projection: "measured-nothing" },
      ]);
    },
  );

  it("names Oxlint from its run when the projection is missing", () => {
    const paths = everyOk({
      entries: [TRACKED, "hone.oxlint.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, projectionFile] = paths.value;

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [{ ...createMissingProjection(projectionFile), mechanism: "oxlint" }],
      tracked: [source],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: { name: "oxlint" },
        projection: "missing",
        file: projectionFile,
      },
    ]);
  });

  it("names nothing for a run whose projection is current, out of date or not needed", () => {
    const paths = everyOk({
      entries: [TRACKED, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, projectionFile] = paths.value;

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [ESLINT_RUN, createOutOfDateProjection(projectionFile), WALKER_RUN],
      tracked: [source],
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
    const paths = everyOk({
      entries: [TRACKED, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, projectionFile] = paths.value;

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [ESLINT_RUN, createOutOfDateProjection(projectionFile)],
      tracked: [source],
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
    const paths = everyOk({
      entries: ["hone.eslint.d.mts", "packages/a/hone.eslint.d.mts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [root, nested] = paths.value;

    const unmeasured = listUnmeasuredEngines({
      runs: [{ ...ESLINT_RUN, comparedOutputs: [root, nested] }],
      tracked: [root, nested],
      selected: SELECTED,
    });

    expect(unmeasured).toEqual([]);
  });

  it("names nothing when the only TypeScript files are the engine's own typed projections", () => {
    const paths = everyOk({
      entries: ["hone.eslint.ts", "packages/a/hone.eslint.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [root, nested] = paths.value;

    const unmeasured = listUnmeasuredEngines({
      runs: [{ ...ESLINT_RUN, comparedOutputs: [root, nested] }],
      tracked: [root, nested],
      selected: SELECTED,
    });

    expect(unmeasured).toEqual([]);
  });

  it.each(["src/a.ts", "hone.walker.d.mts"] as const)(
    "names an engine that measured nothing when %s is tracked beside its own projection outputs",
    (text) => {
      const paths = everyOk({
        entries: ["hone.eslint.d.mts", text] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [output, file] = paths.value;

      const unmeasured = listUnmeasuredEngines({
        runs: [{ ...ESLINT_RUN, comparedOutputs: [output] }],
        tracked: [output, file],
        selected: SELECTED,
      });

      expect(unmeasured).toEqual([MEASURED_NOTHING]);
    },
  );

  it("names the missing projection and not the engine measuring nothing when both hold", () => {
    const paths = everyOk({
      entries: [TRACKED, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, projectionFile] = paths.value;

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [createMissingProjection(projectionFile)],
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
      selected: [...SELECTED, { address: CAST, engine: AUDIT }],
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
    const paths = everyOk({
      entries: [TRACKED, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, projectionFile] = paths.value;

    const engineUnmeasured = listUnmeasuredEngines({
      runs: [
        {
          ...createMissingProjection(projectionFile),
          withoutTypes: [{ reason: "program-failed", detail: "out of memory", files: 2 }],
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
        detail: "out of memory",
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
  mechanism: ESLINT,
  generatedReaders: [],
  inapplicable: [],
  ...request,
});

describe("engineMeasurementOf", () => {
  it("says measured-nothing for a run with selected checks that reported no measured pair", () => {
    const paths = everyOk({ entries: [FILE_A, FILE_B] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, fileB] = paths.value;

    const engineMeasurement = engineMeasurementOf({
      run: createEslintRun({ selected: [CAST], measured: [] }),
      inReach: [fileA, fileB],
    });

    expect(engineMeasurement).toBe("measured-nothing");
  });

  it("says measured-something for a run that reported a measured pair", () => {
    const paths = everyOk({ entries: [FILE_A, FILE_B] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, fileB] = paths.value;

    const engineMeasurement = engineMeasurementOf({
      run: createEslintRun({ selected: [CAST], measured: [{ check: CAST, file: fileA }] }),
      inReach: [fileA, fileB],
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

  it("says nothing-selected for a run with no selected clause", () => {
    const paths = everyOk({ entries: [FILE_A, FILE_B] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, fileB] = paths.value;

    const engineMeasurement = engineMeasurementOf({
      run: createEslintRun({ selected: [], measured: [] }),
      inReach: [fileA, fileB],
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
    const paths = everyOk({
      entries: [
        "packages/a/hone.eslint.mjs",
        "packages/b/hone.eslint.mjs",
        "packages/c/hone.eslint.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [sliceA, sliceB, sliceC] = paths.value;
    const run: NamedEngineRun = {
      ...ESLINT_RUN,
      slices: [
        { file: sliceA, state: "missing" },
        { file: sliceB, state: "out-of-date" },
        {
          file: sliceC,
          state: "unconfigured",
          recovery: {
            kind: "engine-instructions",
            detail: "packages/a has no eslint configuration file on disk",
            afterwards: "check",
          },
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
        recovery: {
          kind: "engine-instructions",
          detail: "packages/a has no eslint configuration file on disk",
          afterwards: "check",
        },
        file: "packages/c/hone.eslint.mjs",
      },
    ]);
  });

  it("names the root projection first, then the package files, when both differ", () => {
    const paths = everyOk({
      entries: [PROJECTION_FILE, "packages/a/hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projectionFile, slice] = paths.value;
    const run: NamedEngineRun = {
      ...createOutOfDateProjection(projectionFile),
      slices: [{ file: slice, state: "out-of-date" }],
    };

    const engineProblems = engineProblemsOf({ runs: [run] });

    expect(engineProblems).toEqual([
      {
        scope: "projection",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: projectionFile,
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
          recovery: {
            kind: "engine-instructions",
            detail: "packages/a has no eslint configuration file on disk",
            afterwards: "check",
          },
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
          recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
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
          recovery: {
            kind: "engine-instructions",
            detail: "packages/a has no eslint configuration file on disk",
            afterwards: "check",
          },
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
    const paths = everyOk({
      entries: ["src/a.ts", "dist", "packages/web"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [sourceFile, distFolder, webFolder] = paths.value;
    const tracked = [sourceFile];
    const excluded = [distFolder];
    const generated = [{ files: ["src/generated"], outsideParty: "openapi" }];
    const nestedRepositories = [webFolder];
    const fixtures = ["__fixtures__"];

    const measurements = createRunMeasurements({
      runs: [],
      selected: [],
      tracked,
      excluded,
      fixtures,
      generated,
      nestedRepositories,
    });

    expect(measurements).toEqual({
      runs: [],
      tracked,
      excluded,
      fixtures,
      generated,
      nestedRepositories,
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
      selected: [{ address: CAST, engine: AUDIT }],
      tracked: [source.value],
      excluded: [],
      fixtures: [],
      generated: [],
      nestedRepositories: [],
    });

    expect(measurements.runs).toEqual([
      {
        mechanism: AUDIT,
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
        { address: CAST, engine: AUDIT, conventions: ["generated"] },
      ],
      tracked: [],
      excluded: [],
      fixtures: [],
      generated: [],
      nestedRepositories: [],
    });

    expect(measurements.runs).toEqual([
      {
        mechanism: ESLINT,
        selected: [naming, CAST],
        generatedReaders: [naming],
        inapplicable: [],
        measured: [],
      },
      {
        mechanism: AUDIT,
        selected: [CAST],
        generatedReaders: [CAST],
        inapplicable: [],
        measured: [],
      },
    ]);
  });
});
