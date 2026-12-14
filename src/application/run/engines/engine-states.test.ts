import { describe, expect, it } from "vitest";

import type { Engine } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { RunMeasurement } from "../../../domain/records/measurement/measured-at.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { NamedEngineProjection, NamedEngineRun } from "../../ports/engine/engine-run.ts";
import {
  engineMeasurementOf,
  engineProblemsOf,
  engineUnmeasuredOf,
  refreshableProjectionOf,
  createRunMeasurements,
} from "./engine-states.ts";

const CAST = "claimed-type#cast-expressions";

const AUDIT = "walker" as const;

const ESLINT = "eslint" as const;

const ESLINT_ENGINE: Engine = { name: "eslint" };

const PROJECTION_FILE = repoPathOf("hone.eslint.mjs");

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

const MISSING_PROJECTION: NamedEngineRun = {
  ...ESLINT_RUN,
  projection: "missing",
  projectionFile: PROJECTION_FILE,
};

const OUT_OF_DATE_PROJECTION: NamedEngineRun = {
  ...ESLINT_RUN,
  projection: "out-of-date",
  projectionFile: PROJECTION_FILE,
};

const NOT_INCLUDED_PROJECTION: NamedEngineRun = {
  ...ESLINT_RUN,
  projection: "not-included",
  projectionFile: PROJECTION_FILE,
  recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
};

const TRACKED = [repoPathOf("src/a.ts")];

describe("engineUnmeasuredOf", () => {
  it("names the engine a run left out of effect because its projection is not written", () => {
    const engineUnmeasured = engineUnmeasuredOf({
      runs: [MISSING_PROJECTION],
      tracked: TRACKED,
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: repoPathOf("hone.eslint.mjs"),
      },
    ]);
  });

  it("names the engine a run left out of effect because the team's configuration does not include its projection", () => {
    const engineUnmeasured = engineUnmeasuredOf({
      runs: [NOT_INCLUDED_PROJECTION],
      tracked: TRACKED,
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "not-included",
        file: repoPathOf("hone.eslint.mjs"),
        nestedConfigurations: [],
        recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
      },
    ]);
  });

  it.each<NamedEngineRun>([
    { ...NOT_INCLUDED_PROJECTION, recovery: { kind: "include-projection" } },
    { ...ESLINT_RUN, projection: "current-with-file", projectionFile: PROJECTION_FILE },
    OUT_OF_DATE_PROJECTION,
  ])("names a nested folder beyond all measured coverage when projection is $projection", (run) => {
    const folder = repoPathOf("pkg");

    const engineUnmeasured = engineUnmeasuredOf({
      runs: [
        {
          ...run,
          nestedConfigurations: [folder],
        },
      ],
      tracked: TRACKED,
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "not-included",
        file: repoPathOf("hone.eslint.mjs"),
        nestedConfigurations: [folder],
        recovery: { kind: "include-projection" },
      },
    ]);
  });

  it("names Oxlint from its run when the projection is missing", () => {
    const engineUnmeasured = engineUnmeasuredOf({
      runs: [
        {
          ...MISSING_PROJECTION,
          mechanism: "oxlint",
          projectionFile: repoPathOf("hone.oxlint.json"),
        },
      ],
      tracked: TRACKED,
      selected: [],
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: { name: "oxlint" },
        projection: "missing",
        file: repoPathOf("hone.oxlint.json"),
      },
    ]);
  });

  it("names nothing for a run whose projection is current, out of date or not needed", () => {
    const engineUnmeasured = engineUnmeasuredOf({
      runs: [ESLINT_RUN, OUT_OF_DATE_PROJECTION, WALKER_RUN],
      tracked: TRACKED,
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
    const engineUnmeasured = engineUnmeasuredOf({
      runs: [ESLINT_RUN, OUT_OF_DATE_PROJECTION],
      tracked: TRACKED,
      selected: SELECTED,
    });

    expect(engineUnmeasured).toEqual([MEASURED_NOTHING, MEASURED_NOTHING]);
  });

  it("names nothing for an engine with selected checks when the tree holds no TypeScript file to measure", () => {
    const engineUnmeasured = engineUnmeasuredOf({
      runs: [ESLINT_RUN],
      tracked: [repoPathOf("README.md")],
      selected: SELECTED,
    });

    expect(engineUnmeasured).toEqual([]);
  });

  it("names nothing when the only TypeScript files are the engine's own projection outputs", () => {
    const unmeasured = engineUnmeasuredOf({
      runs: [
        {
          ...ESLINT_RUN,
          comparedOutputs: [
            repoPathOf("hone.eslint.d.mts"),
            repoPathOf("packages/a/hone.eslint.d.mts"),
          ],
        },
      ],
      tracked: [repoPathOf("hone.eslint.d.mts"), repoPathOf("packages/a/hone.eslint.d.mts")],
      selected: SELECTED,
    });

    expect(unmeasured).toEqual([]);
  });

  it("names nothing when the only TypeScript files are the engine's own typed projections", () => {
    const unmeasured = engineUnmeasuredOf({
      runs: [
        {
          ...ESLINT_RUN,
          comparedOutputs: [repoPathOf("hone.eslint.ts"), repoPathOf("packages/a/hone.eslint.ts")],
        },
      ],
      tracked: [repoPathOf("hone.eslint.ts"), repoPathOf("packages/a/hone.eslint.ts")],
      selected: SELECTED,
    });

    expect(unmeasured).toEqual([]);
  });

  it.each([repoPathOf("src/a.ts"), repoPathOf("hone.walker.d.mts")])(
    "names an engine that measured nothing when %s is tracked beside its own projection outputs",
    (file) => {
      const unmeasured = engineUnmeasuredOf({
        runs: [
          {
            ...ESLINT_RUN,
            comparedOutputs: [repoPathOf("hone.eslint.d.mts")],
          },
        ],
        tracked: [repoPathOf("hone.eslint.d.mts"), file],
        selected: SELECTED,
      });

      expect(unmeasured).toEqual([MEASURED_NOTHING]);
    },
  );

  it("names the missing projection and not the engine measuring nothing when both hold", () => {
    const engineUnmeasured = engineUnmeasuredOf({
      runs: [MISSING_PROJECTION],
      tracked: TRACKED,
      selected: SELECTED,
    });

    expect(engineUnmeasured).toEqual([
      {
        kind: "engine-not-run",
        engine: ESLINT_ENGINE,
        projection: "missing",
        file: repoPathOf("hone.eslint.mjs"),
      },
    ]);
  });

  it("names nothing for an engine that measured a file, or one that needs no projection", () => {
    const engineUnmeasured = engineUnmeasuredOf({
      runs: [
        {
          ...ESLINT_RUN,
          measured: [{ check: CAST, file: repoPathOf("src/a.ts"), ruleSet: "hone" }],
        },
        WALKER_RUN,
      ],
      tracked: TRACKED,
      selected: [...SELECTED, { address: CAST, engine: AUDIT }],
    });

    expect(engineUnmeasured).toEqual([]);
  });

  it("names nothing for an engine with no selected check", () => {
    const engineUnmeasured = engineUnmeasuredOf({
      runs: [ESLINT_RUN],
      tracked: TRACKED,
      selected: [],
    });

    expect(engineUnmeasured).toEqual([]);
  });
});

const FILE_A = repoPathOf("src/a.ts");

const FILE_B = repoPathOf("src/b.ts");

const createEslintRun = (
  request: Pick<RunMeasurement, "selected" | "measured">,
): RunMeasurement => ({
  mechanism: ESLINT,
  generatedReaders: [],
  ...request,
});

const IN_REACH = [FILE_A, FILE_B];

describe("engineMeasurementOf", () => {
  it("says measured-nothing for a run with selected checks that reported no measured pair", () => {
    const engineMeasurement = engineMeasurementOf({
      run: createEslintRun({ selected: [CAST], measured: [] }),
      inReach: IN_REACH,
    });

    expect(engineMeasurement).toBe("measured-nothing");
  });

  it("says measured-something for a run that reported a measured pair", () => {
    const engineMeasurement = engineMeasurementOf({
      run: createEslintRun({ selected: [CAST], measured: [{ check: CAST, file: FILE_A }] }),
      inReach: IN_REACH,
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
    const engineMeasurement = engineMeasurementOf({
      run: createEslintRun({ selected: [], measured: [] }),
      inReach: IN_REACH,
    });

    expect(engineMeasurement).toBe("nothing-selected");
  });
});

describe("engineProblemsOf", () => {
  it("turns an obsolete runner output into a problem naming the file", () => {
    const file = repoPathOf("hone.eslint.ts");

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
    const engineProblems = engineProblemsOf({
      runs: [OUT_OF_DATE_PROJECTION],
    });

    expect(engineProblems).toEqual([
      {
        scope: "projection",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: repoPathOf("hone.eslint.mjs"),
      },
    ]);
  });

  it("names each package file a run found missing, out of date or not loaded, beside a current root projection", () => {
    const run: NamedEngineRun = {
      ...ESLINT_RUN,
      slices: [
        { file: repoPathOf("packages/a/hone.eslint.mjs"), state: "missing" },
        { file: repoPathOf("packages/b/hone.eslint.mjs"), state: "out-of-date" },
        {
          file: repoPathOf("packages/c/hone.eslint.mjs"),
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
    const run: NamedEngineRun = {
      ...OUT_OF_DATE_PROJECTION,
      slices: [{ file: repoPathOf("packages/a/hone.eslint.mjs"), state: "out-of-date" }],
    };

    const engineProblems = engineProblemsOf({ runs: [run] });

    expect(engineProblems).toEqual([
      {
        scope: "projection",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: repoPathOf("hone.eslint.mjs"),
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
    const engineProblems = engineProblemsOf({
      runs: [ESLINT_RUN, MISSING_PROJECTION, NOT_INCLUDED_PROJECTION, WALKER_RUN],
    });

    expect(engineProblems).toEqual([]);
  });
});

describe("refreshableProjectionOf", () => {
  it("requires refreshing when an obsolete projection file is present", () => {
    const problem = {
      scope: "file",
      engine: ESLINT_ENGINE,
      state: "left-over",
      file: repoPathOf("hone.eslint.ts"),
    } as const;

    const refreshableProjection = refreshableProjectionOf({ problems: [problem], unmeasured: [] });

    expect(refreshableProjection).toEqual(problem);
  });
  const SLICE = repoPathOf("packages/a/hone.eslint.mjs");

  const MISSING_ROOT = {
    kind: "engine-not-run",
    engine: ESLINT_ENGINE,
    projection: "missing",
    file: repoPathOf("hone.eslint.mjs"),
  } as const;

  it("is nothing when there are no problems and nothing unmeasured", () => {
    const refreshableProjection = refreshableProjectionOf({ problems: [], unmeasured: [] });

    expect(refreshableProjection).toBeUndefined();
  });

  it("is nothing for a slice no configuration loads, which project does not repair", () => {
    const refreshableProjection = refreshableProjectionOf({
      problems: [
        {
          scope: "slice",
          engine: ESLINT_ENGINE,
          state: "unconfigured",
          recovery: { kind: "generate-configuration" },
          file: SLICE,
        },
      ],
      unmeasured: [],
    });

    expect(refreshableProjection).toBeUndefined();
  });

  it("is nothing for an engine that measured nothing or is not included, which project does not repair", () => {
    const refreshableProjection = refreshableProjectionOf({
      problems: [],
      unmeasured: [
        { kind: "engine-not-run", engine: ESLINT_ENGINE, projection: "measured-nothing" },
        {
          kind: "engine-not-run",
          engine: ESLINT_ENGINE,
          projection: "not-included",
          file: repoPathOf("hone.eslint.mjs"),
          nestedConfigurations: [],
          recovery: { kind: "include-projection" },
        },
      ],
    });

    expect(refreshableProjection).toBeUndefined();
  });

  it("is the out-of-date root projection", () => {
    const problem = {
      scope: "projection",
      engine: ESLINT_ENGINE,
      state: "out-of-date",
      file: repoPathOf("hone.eslint.mjs"),
    } as const;

    const refreshableProjection = refreshableProjectionOf({ problems: [problem], unmeasured: [] });

    expect(refreshableProjection).toBe(problem);
  });

  it("is the root projection that is not written", () => {
    const refreshableProjection = refreshableProjectionOf({
      problems: [],
      unmeasured: [MISSING_ROOT],
    });

    expect(refreshableProjection).toBe(MISSING_ROOT);
  });

  it.each(["missing", "out-of-date"] as const)("is a slice that is %s", (state) => {
    const problem = { scope: "slice", engine: ESLINT_ENGINE, state, file: SLICE } as const;

    const refreshableProjection = refreshableProjectionOf({
      problems: [
        {
          scope: "slice",
          engine: ESLINT_ENGINE,
          state: "unconfigured",
          recovery: { kind: "generate-configuration" },
          file: SLICE,
        },
        problem,
      ],
      unmeasured: [],
    });

    expect(refreshableProjection).toBe(problem);
  });
});

describe("createRunMeasurements", () => {
  it("carries the folders with their own hone.config.json beside the tracked, excluded and generated paths", () => {
    const tracked = [repoPathOf("src/a.ts")];
    const excluded = [repoPathOf("dist")];
    const generated = [{ files: ["src/generated"], outsideParty: "openapi" }];
    const nestedRepositories = [repoPathOf("packages/web")];

    const measurements = createRunMeasurements({
      runs: [],
      selected: [],
      tracked,
      excluded,
      generated,
      nestedRepositories,
    });

    expect(measurements).toEqual({ runs: [], tracked, excluded, generated, nestedRepositories });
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
      generated: [],
      nestedRepositories: [],
    });

    expect(measurements.runs).toEqual([
      { mechanism: ESLINT, selected: [naming, CAST], generatedReaders: [naming], measured: [] },
      { mechanism: AUDIT, selected: [CAST], generatedReaders: [CAST], measured: [] },
    ]);
  });
});
