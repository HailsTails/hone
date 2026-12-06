import { assert, describe, expect, it } from "vitest";

import type { Engine } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { RunMeasurement } from "../../../domain/records/measurement/measured-at.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { NamedEngineProjection, NamedEngineRun } from "../../ports/engine/engine-run.ts";
import {
  engineMeasurementOf,
  engineProblemsOf,
  engineUnmeasuredOf,
  refreshableProjectionOf,
} from "./engine-states.ts";

const HONE_WALKER_D_MTS = "hone.walker.d.mts";

const SLICE_PROJECTION_FILE = "packages/a/hone.eslint.mjs";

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
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

const WALKER_RUN: NamedEngineRun = { ...ESLINT_RUN, mechanism: AUDIT, projection: "none" };

const MISSING_PROJECTION = {
  ...ESLINT_RUN,
  projection: "missing",
} satisfies Omit<NamedEngineRun, "projectionFile">;

const OUT_OF_DATE_PROJECTION = {
  ...ESLINT_RUN,
  projection: "out-of-date",
} satisfies Omit<NamedEngineRun, "projectionFile">;

const NOT_INCLUDED_PROJECTION = {
  ...ESLINT_RUN,
  projection: "not-included",
  recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
} satisfies Omit<
  Extract<NamedEngineRun, { readonly projection: "not-included" }>,
  "projectionFile"
>;

describe("engineUnmeasuredOf", () => {
  it("names the engine a run left out of effect because its projection is not written", () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeEslintMjs, fileA] = paths.value;

    const engineUnmeasured = engineUnmeasuredOf({
      runs: [{ ...MISSING_PROJECTION, projectionFile: honeEslintMjs }],
      tracked: [fileA],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: honeEslintMjs,
      },
    ]);
  });

  it("names the engine a run left out of effect because the team's configuration does not include its projection", () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeEslintMjs, fileA] = paths.value;

    const engineUnmeasured = engineUnmeasuredOf({
      runs: [{ ...NOT_INCLUDED_PROJECTION, projectionFile: honeEslintMjs }],
      tracked: [fileA],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "not-included",
        file: honeEslintMjs,
        nestedConfigurations: [],
        recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
      },
    ]);
  });

  it.each([
    { ...NOT_INCLUDED_PROJECTION, recovery: { kind: "include-projection" } },
    { ...ESLINT_RUN, projection: "current-with-file" },
    OUT_OF_DATE_PROJECTION,
  ] as const)(
    "names a nested folder beyond all measured coverage when projection is $projection",
    (run) => {
      const paths = everyOk({
        entries: ["pkg", "hone.eslint.mjs", FILE_A] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [pkg, honeEslintMjs, fileA] = paths.value;

      const folder = pkg;

      const engineUnmeasured = engineUnmeasuredOf({
        runs: [
          {
            ...run,
            projectionFile: honeEslintMjs,
            nestedConfigurations: [folder],
          },
        ],
        tracked: [fileA],
        selected: [],
      });

      expect(engineUnmeasured).toEqual([
        {
          kind: "engine-not-run",
          engine: ESLINT_ENGINE,
          projection: "not-included",
          file: honeEslintMjs,
          nestedConfigurations: [folder],
          recovery: { kind: "include-projection" },
        },
      ]);
    },
  );

  it("names Oxlint from its run when the projection is missing", () => {
    const paths = everyOk({
      entries: ["hone.oxlint.json", FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeOxlintJson, fileA] = paths.value;

    const engineUnmeasured = engineUnmeasuredOf({
      runs: [
        {
          ...MISSING_PROJECTION,
          mechanism: "oxlint",
          projectionFile: honeOxlintJson,
        },
      ],
      tracked: [fileA],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: { name: "oxlint" },
        projection: "missing",
        file: honeOxlintJson,
      },
    ]);
  });

  it("names nothing for a run whose projection is current, out of date or not needed", () => {
    const paths = everyOk({
      entries: [PROJECTION_FILE, FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projectionFile, fileA] = paths.value;

    const engineUnmeasured = engineUnmeasuredOf({
      runs: [ESLINT_RUN, { ...OUT_OF_DATE_PROJECTION, projectionFile }, WALKER_RUN],
      tracked: [fileA],
      selected: [],
    });

    expect(engineUnmeasured).toEqual([]);
  });
});

describe("engineUnmeasuredOf, an engine that measured nothing", () => {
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
      entries: [PROJECTION_FILE, FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [projectionFile, fileA] = paths.value;

    const engineUnmeasured = engineUnmeasuredOf({
      runs: [ESLINT_RUN, { ...OUT_OF_DATE_PROJECTION, projectionFile }],
      tracked: [fileA],
      selected: SELECTED,
    });

    expect(engineUnmeasured).toEqual([MEASURED_NOTHING, MEASURED_NOTHING]);
  });

  it("names nothing for an engine with selected checks when the tree holds no TypeScript file to measure", () => {
    const readmeMd = createRepoPath("README.md");
    assert(readmeMd.outcome === "ok");

    const engineUnmeasured = engineUnmeasuredOf({
      runs: [ESLINT_RUN],
      tracked: [readmeMd.value],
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
    const [honeEslintDMts, aHoneEslintDMts] = paths.value;

    const unmeasured = engineUnmeasuredOf({
      runs: [
        {
          ...ESLINT_RUN,
          comparedOutputs: [honeEslintDMts, aHoneEslintDMts],
        },
      ],
      tracked: [honeEslintDMts, aHoneEslintDMts],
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
    const [honeEslintTs, aHoneEslintTs] = paths.value;

    const unmeasured = engineUnmeasuredOf({
      runs: [
        {
          ...ESLINT_RUN,
          comparedOutputs: [honeEslintTs, aHoneEslintTs],
        },
      ],
      tracked: [honeEslintTs, aHoneEslintTs],
      selected: SELECTED,
    });

    expect(unmeasured).toEqual([]);
  });

  it.each([FILE_A, HONE_WALKER_D_MTS] as const)(
    "names an engine that measured nothing when %s is tracked beside its own projection outputs",
    (text) => {
      const file = createRepoPath(text);
      assert(file.outcome === "ok");
      const honeEslintDMts = createRepoPath("hone.eslint.d.mts");
      assert(honeEslintDMts.outcome === "ok");

      const unmeasured = engineUnmeasuredOf({
        runs: [
          {
            ...ESLINT_RUN,
            comparedOutputs: [honeEslintDMts.value],
          },
        ],
        tracked: [honeEslintDMts.value, file.value],
        selected: SELECTED,
      });

      expect(unmeasured).toEqual([MEASURED_NOTHING]);
    },
  );

  it("names the missing projection and not the engine measuring nothing when both hold", () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [honeEslintMjs, fileA] = paths.value;

    const engineUnmeasured = engineUnmeasuredOf({
      runs: [{ ...MISSING_PROJECTION, projectionFile: honeEslintMjs }],
      tracked: [fileA],
      selected: SELECTED,
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: honeEslintMjs,
      },
    ]);
  });

  it("names nothing for an engine that measured a file, one that needs no projection, or one with no selected check", () => {
    const aTs = createRepoPath("src/a.ts");
    assert(aTs.outcome === "ok");

    const engineUnmeasured = engineUnmeasuredOf({
      runs: [
        {
          ...ESLINT_RUN,
          measured: [{ check: CAST, file: aTs.value }],
        },
        WALKER_RUN,
      ],
      tracked: [aTs.value],
      selected: [...SELECTED, { address: CAST, engine: AUDIT }],
    });

    expect(engineUnmeasured).toEqual([]);
    const unmeasuredWithNoneSelected = engineUnmeasuredOf({
      runs: [ESLINT_RUN],
      tracked: [aTs.value],
      selected: [],
    });

    expect(unmeasuredWithNoneSelected).toEqual([]);
  });
});

const FILE_A = "src/a.ts";

const FILE_B = "src/b.ts";

const eslintRun = (request: Pick<RunMeasurement, "selected" | "measured">): RunMeasurement => ({
  mechanism: ESLINT,
  ...request,
});

describe("engineMeasurementOf", () => {
  it("says measured-nothing for a run with selected checks that reported no measured pair", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB] = paths.value;

    const engineMeasurement = engineMeasurementOf({
      run: eslintRun({ selected: [CAST], measured: [] }),
      inReach: [fileA, fileB],
    });

    expect(engineMeasurement).toBe("measured-nothing");
  });

  it("says measured-something for a run that reported a measured pair", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB] = paths.value;

    const engineMeasurement = engineMeasurementOf({
      run: eslintRun({ selected: [CAST], measured: [{ check: CAST, file: fileA }] }),
      inReach: [fileA, fileB],
    });

    expect(engineMeasurement).toBe("measured-something");
  });

  it("says nothing-to-measure for a run with selected checks when no file is in its reach", () => {
    const engineMeasurement = engineMeasurementOf({
      run: eslintRun({ selected: [CAST], measured: [] }),
      inReach: [],
    });

    expect(engineMeasurement).toBe("nothing-to-measure");
  });

  it("says nothing-selected for a run with no selected clause", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB] = paths.value;

    const engineMeasurement = engineMeasurementOf({
      run: eslintRun({ selected: [], measured: [] }),
      inReach: [fileA, fileB],
    });

    expect(engineMeasurement).toBe("nothing-selected");
  });
});

describe("engineProblemsOf", () => {
  it("turns an obsolete runner output into a problem naming the file", () => {
    const honeEslintTs = createRepoPath("hone.eslint.ts");
    assert(honeEslintTs.outcome === "ok");

    const file = honeEslintTs.value;

    const engineProblems = engineProblemsOf({
      runs: [
        {
          ...ESLINT_RUN,
          slices: [{ state: "left-over", file }],
        },
      ],
    });

    expect(engineProblems).toEqual([
      { scope: "file", engine: ESLINT_ENGINE, state: "left-over", file },
    ]);
  });
  it("names the engine whose projection differs from what project writes now", () => {
    const honeEslintMjs = createRepoPath("hone.eslint.mjs");
    assert(honeEslintMjs.outcome === "ok");

    const engineProblems = engineProblemsOf({
      runs: [{ ...OUT_OF_DATE_PROJECTION, projectionFile: honeEslintMjs.value }],
    });

    expect(engineProblems).toEqual([
      {
        scope: "projection",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: honeEslintMjs.value,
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
    const [aHoneEslintMjs, bHoneEslintMjs, cHoneEslintMjs] = paths.value;

    const run: NamedEngineRun = {
      ...ESLINT_RUN,
      slices: [
        { file: aHoneEslintMjs, state: "missing" },
        { file: bHoneEslintMjs, state: "out-of-date" },
        {
          file: cHoneEslintMjs,
          state: "unconfigured",
          recovery: { kind: "generate-configuration" },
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
        recovery: { kind: "generate-configuration" },
        file: "packages/c/hone.eslint.mjs",
      },
    ]);
  });

  it("names the root projection first, then the package files, when both differ", () => {
    const paths = everyOk({
      entries: ["packages/a/hone.eslint.mjs", "hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [aHoneEslintMjs, honeEslintMjs] = paths.value;

    const run: NamedEngineRun = {
      ...OUT_OF_DATE_PROJECTION,
      projectionFile: honeEslintMjs,
      slices: [{ file: aHoneEslintMjs, state: "out-of-date" }],
    };

    const engineProblems = engineProblemsOf({ runs: [run] });

    expect(engineProblems).toEqual([
      {
        scope: "projection",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: honeEslintMjs,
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
        { ...MISSING_PROJECTION, projectionFile: projectionFile.value },
        { ...NOT_INCLUDED_PROJECTION, projectionFile: projectionFile.value },
        WALKER_RUN,
      ],
    });

    expect(engineProblems).toEqual([]);
  });
});

describe("refreshableProjectionOf", () => {
  it("requires refreshing when an obsolete projection file is present", () => {
    const honeEslintTs = createRepoPath("hone.eslint.ts");
    assert(honeEslintTs.outcome === "ok");

    const problem = {
      scope: "file",
      engine: ESLINT_ENGINE,
      state: "left-over",
      file: honeEslintTs.value,
    } as const;

    const refreshableProjection = refreshableProjectionOf({ problems: [problem], unmeasured: [] });

    expect(refreshableProjection).toEqual(problem);
  });
  it("is nothing when there are no problems and nothing unmeasured", () => {
    const refreshableProjection = refreshableProjectionOf({ problems: [], unmeasured: [] });

    expect(refreshableProjection).toBeUndefined();
  });

  it("is nothing for a slice no configuration loads, which project does not repair", () => {
    const sliceProjectionFile = createRepoPath(SLICE_PROJECTION_FILE);
    assert(sliceProjectionFile.outcome === "ok");

    const refreshableProjection = refreshableProjectionOf({
      problems: [
        {
          scope: "slice",
          engine: ESLINT_ENGINE,
          state: "unconfigured",
          recovery: { kind: "generate-configuration" },
          file: sliceProjectionFile.value,
        },
      ],
      unmeasured: [],
    });

    expect(refreshableProjection).toBeUndefined();
  });

  it("is nothing for an engine that measured nothing or is not included, which project does not repair", () => {
    const honeEslintMjs = createRepoPath("hone.eslint.mjs");
    assert(honeEslintMjs.outcome === "ok");

    const refreshableProjection = refreshableProjectionOf({
      problems: [],
      unmeasured: [
        { kind: "engine-not-run", engine: ESLINT_ENGINE, projection: "measured-nothing" },
        {
          kind: "engine-not-run",
          engine: ESLINT_ENGINE,
          projection: "not-included",
          file: honeEslintMjs.value,
          nestedConfigurations: [],
          recovery: { kind: "include-projection" },
        },
      ],
    });

    expect(refreshableProjection).toBeUndefined();
  });

  it("is the out-of-date root projection", () => {
    const honeEslintMjs = createRepoPath("hone.eslint.mjs");
    assert(honeEslintMjs.outcome === "ok");

    const problem = {
      scope: "projection",
      engine: ESLINT_ENGINE,
      state: "out-of-date",
      file: honeEslintMjs.value,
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
    const sliceProjectionFile = createRepoPath(SLICE_PROJECTION_FILE);
    assert(sliceProjectionFile.outcome === "ok");

    const problem = {
      scope: "slice",
      engine: ESLINT_ENGINE,
      state,
      file: sliceProjectionFile.value,
    } as const;

    const refreshableProjection = refreshableProjectionOf({
      problems: [
        {
          scope: "slice",
          engine: ESLINT_ENGINE,
          state: "unconfigured",
          recovery: { kind: "generate-configuration" },
          file: sliceProjectionFile.value,
        },
        problem,
      ],
      unmeasured: [],
    });

    expect(refreshableProjection).toBe(problem);
  });
});
