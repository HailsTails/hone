import { assert, describe, expect, it } from "vitest";

import { createCheckEngines } from "../../language-layer/rule-content.ts";
import type { Check, Symptom } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { areRepoPaths } from "../../repository/repo-paths.ts";
import type { ReachedPlace } from "../hone-records/record-reach.ts";
import {
  type Measurement,
  type MeasurementIndex,
  createMeasurementIndex,
  mapPlaceToMeasurement,
  type RunMeasurement,
  type RunMeasurements,
} from "./measured-at.ts";

const ESLINT = "eslint" as const;

const SYMPTOM: Symptom = {
  ruleSet: "hone",
  name: "claimed-type",
  title: "Claimed type",
  seen: "Seen.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const CAST = "claimed-type#cast-expressions";

const OTHER_CHECK = "claimed-type#non-null-assertions";

const FILE_A = "src/a.ts";

const FILE_B = "src/b.ts";

const CHECK: Check = {
  name: "cast-expressions",
  symptom: SYMPTOM,
  page: "claimed-type/cast-expressions.md",
  engines: [{ name: "eslint" }],
  forms: [],
  findingSpecifics: [],
};

const ENGINES = createCheckEngines({ catalogues: [{ checks: [CHECK] }] });

const AT_FILE_A = { check: CHECK } satisfies Omit<ReachedPlace, "file">;

const createRunsIndex = (request: {
  readonly runs: readonly RunMeasurement[];
  readonly tracked: readonly RepoPath[];
}): MeasurementIndex =>
  createMeasurementIndex({
    measurements: {
      runs: request.runs,
      tracked: request.tracked,
      nestedRepositories: [],
      generated: [],
      excluded: [],
      fixtures: [],
      vendored: [],
      vendoredEdits: { readers: [], files: [] },
    },
    engines: ENGINES,
  });

const createEslintRun = (
  request: Pick<RunMeasurement, "selected" | "measured">,
): RunMeasurement => ({
  engine: ESLINT,
  generatedReaders: [],
  inapplicable: [],
  ...request,
});

describe("mapPlaceToMeasurement", () => {
  it("says measured when a run of an engine selected the check and reported it measured at the file", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const measurement = mapPlaceToMeasurement({
      measurements: createRunsIndex({
        tracked: [fileA.value, fileB.value],
        runs: [
          createEslintRun({ selected: [CAST], measured: [{ check: CAST, file: fileA.value }] }),
        ],
      }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("measured");
  });

  it("says not-measured when the run selected the check and measured it at other files only", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const measurement = mapPlaceToMeasurement({
      measurements: createRunsIndex({
        tracked: [fileA.value, fileB.value],
        runs: [
          createEslintRun({ selected: [CAST], measured: [{ check: CAST, file: fileB.value }] }),
        ],
      }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("not-measured");
  });

  it("says not-measured when the run measured the file for another check only", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const measurement = mapPlaceToMeasurement({
      measurements: createRunsIndex({
        tracked: [fileA.value, fileB.value],
        runs: [
          createEslintRun({
            selected: [CAST],
            measured: [{ check: OTHER_CHECK, file: fileA.value }],
          }),
        ],
      }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("not-measured");
  });

  it("says inapplicable when the run says the check does not apply at the file", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const run = createEslintRun({ selected: [CAST], measured: [] });

    const measurement = mapPlaceToMeasurement({
      measurements: createRunsIndex({
        tracked: [fileA.value],
        runs: [{ ...run, inapplicable: [{ check: CAST, file: fileA.value }] }],
      }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("inapplicable");
  });

  it("says not-run when no run of an engine selected the check", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const measurement = mapPlaceToMeasurement({
      measurements: createRunsIndex({
        tracked: [fileA.value, fileB.value],
        runs: [
          createEslintRun({ selected: [OTHER_CHECK], measured: [] }),
          {
            engine: "walker",
            selected: [CAST],
            generatedReaders: [],
            inapplicable: [],
            measured: [],
          },
        ],
      }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("not-run");
  });

  it.each<{
    readonly expected: Measurement;
    readonly createSetting: (folder: RepoPath) => Partial<RunMeasurements>;
  }>([
    { expected: "gone", createSetting: () => ({}) },
    { expected: "excluded", createSetting: (folder) => ({ excluded: [folder] }) },
    {
      expected: "fixture",
      createSetting: (folder) => ({ fixtures: [{ folders: ["."], names: [folder] }] }),
    },
    {
      expected: "nested-repository",
      createSetting: (folder) => ({ nestedRepositories: [folder] }),
    },
  ])(
    "says $expected, not not-run, when no run selected the check either",
    ({ expected, createSetting }) => {
      const paths = { file: FILE_A, folder: "src" };
      assert(areRepoPaths(paths));
      const { file, folder } = paths;
      const measurements: RunMeasurements = {
        runs: [],
        tracked: [],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
        vendored: [],
        vendoredEdits: { readers: [], files: [] },
        ...createSetting(folder),
      };

      const measurement = mapPlaceToMeasurement({
        measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
        reached: { ...AT_FILE_A, file },
      });

      expect(measurement).toBe(expected);
    },
  );

  it("says measured for an edited vendored path, also when it is gone, to a check that reads vendored", () => {
    const paths = { folder: "src", file: FILE_A, other: FILE_B };
    assert(areRepoPaths(paths));
    const measurements: RunMeasurements = {
      runs: [createEslintRun({ selected: [CAST], measured: [] })],
      tracked: [],
      nestedRepositories: [],
      generated: [],
      excluded: [],
      fixtures: [],
      vendored: [{ folder: paths.folder, outsideParty: "acme", version: "2.1.0" }],
      vendoredEdits: { readers: [CAST], files: [paths.file] },
    };

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
      reached: { ...AT_FILE_A, file: paths.file },
    });

    expect(measurement).toBe("measured");
  });

  it("says inapplicable for a vendored path nobody edited, also when it is gone, to a check that reads vendored", () => {
    const paths = { folder: "src", file: FILE_A, other: FILE_B };
    assert(areRepoPaths(paths));
    const measurements: RunMeasurements = {
      runs: [createEslintRun({ selected: [CAST], measured: [] })],
      tracked: [],
      nestedRepositories: [],
      generated: [],
      excluded: [],
      fixtures: [],
      vendored: [{ folder: paths.folder, outsideParty: "acme", version: "2.1.0" }],
      vendoredEdits: { readers: [CAST], files: [paths.other] },
    };

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
      reached: { ...AT_FILE_A, file: paths.file },
    });

    expect(measurement).toBe("inapplicable");
  });

  it("says vendored, not fixture, for an edited vendored path to a check that does not read vendored", () => {
    const paths = { folder: "src", file: FILE_A, other: FILE_B };
    assert(areRepoPaths(paths));
    const measurements: RunMeasurements = {
      runs: [createEslintRun({ selected: [CAST], measured: [] })],
      tracked: [],
      nestedRepositories: [],
      generated: [],
      excluded: [],
      fixtures: [{ folders: ["."], names: ["src"] }],
      vendored: [{ folder: paths.folder, outsideParty: "acme", version: "2.1.0" }],
      vendoredEdits: { readers: [OTHER_CHECK], files: [paths.file] },
    };

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
      reached: { ...AT_FILE_A, file: paths.file },
    });

    expect(measurement).toBe("vendored");
  });

  it("says not-run for a vendored path when no run selected the check", () => {
    const paths = { folder: "src", file: FILE_A, other: FILE_B };
    assert(areRepoPaths(paths));
    const measurements: RunMeasurements = {
      runs: [],
      tracked: [],
      nestedRepositories: [],
      generated: [],
      excluded: [],
      fixtures: [],
      vendored: [{ folder: paths.folder, outsideParty: "acme", version: "2.1.0" }],
      vendoredEdits: { readers: [], files: [] },
    };

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
      reached: { ...AT_FILE_A, file: paths.file },
    });

    expect(measurement).toBe("not-run");
  });

  it("says gone when the run selected the check and the place is no longer in the tree", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const measurements: RunMeasurements = {
      runs: [createEslintRun({ selected: [CAST], measured: [] })],
      tracked: [fileB.value],
      nestedRepositories: [],
      generated: [],
      excluded: [],
      fixtures: [],
      vendored: [],
      vendoredEdits: { readers: [], files: [] },
    };

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("gone");
  });

  it("says excluded, not gone, when the settings exclude the file, which is also out of the tracked files", () => {
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const measurements: RunMeasurements = {
      runs: [createEslintRun({ selected: [CAST], measured: [] })],
      tracked: [fileB.value],
      nestedRepositories: [],
      generated: [],
      excluded: [fileA.value],
      fixtures: [],
      vendored: [],
      vendoredEdits: { readers: [], files: [] },
    };

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("excluded");
  });

  it("says excluded for a file inside an excluded folder", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const srcFolder = createRepoPath("src");
    assert(srcFolder.outcome === "ok");

    const measurements: RunMeasurements = {
      runs: [createEslintRun({ selected: [CAST], measured: [] })],
      tracked: [fileA.value],
      nestedRepositories: [],
      generated: [],
      excluded: [srcFolder.value],
      fixtures: [],
      vendored: [],
      vendoredEdits: { readers: [], files: [] },
    };

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("excluded");
  });

  it("says fixture, not gone, for a file in a fixture folder, which is out of the tracked files", () => {
    const orderFixture = createRepoPath("src/fixtures/order.ts");
    assert(orderFixture.outcome === "ok");

    const measurements: RunMeasurements = {
      runs: [createEslintRun({ selected: [CAST], measured: [] })],
      tracked: [],
      nestedRepositories: [],
      generated: [],
      excluded: [],
      fixtures: [{ folders: ["."], names: ["fixtures"] }],
      vendored: [],
      vendoredEdits: { readers: [], files: [] },
    };

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
      reached: { ...AT_FILE_A, file: orderFixture.value },
    });

    expect(measurement).toBe("fixture");
  });

  it("says excluded, not fixture, for a fixture file inside an excluded folder", () => {
    const orderFixture = createRepoPath("src/fixtures/order.ts");
    assert(orderFixture.outcome === "ok");
    const srcFolder = createRepoPath("src");
    assert(srcFolder.outcome === "ok");

    const measurements: RunMeasurements = {
      runs: [createEslintRun({ selected: [CAST], measured: [] })],
      tracked: [],
      nestedRepositories: [],
      generated: [],
      excluded: [srcFolder.value],
      fixtures: [{ folders: ["."], names: ["fixtures"] }],
      vendored: [],
      vendoredEdits: { readers: [], files: [] },
    };

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
      reached: { ...AT_FILE_A, file: orderFixture.value },
    });

    expect(measurement).toBe("excluded");
  });

  it("says nested-repository for a file in a folder with its own hone.config.json", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const srcFolder = createRepoPath("src");
    assert(srcFolder.outcome === "ok");

    const measurements: RunMeasurements = {
      runs: [createEslintRun({ selected: [CAST], measured: [] })],
      tracked: [],
      nestedRepositories: [srcFolder.value],
      generated: [],
      excluded: [],
      fixtures: [],
      vendored: [],
      vendoredEdits: { readers: [], files: [] },
    };

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("nested-repository");
  });

  it.each([
    { generatedReaders: [CAST], expected: "generated" },
    { generatedReaders: [], expected: "not-measured" },
  ] as const)(
    "says $expected for a tracked file that generated holds when the run's checks reading generated are $generatedReaders",
    ({ generatedReaders, expected }) => {
      const fileA = createRepoPath(FILE_A);
      assert(fileA.outcome === "ok");

      const measurements: RunMeasurements = {
        runs: [
          { engine: ESLINT, selected: [CAST], generatedReaders, inapplicable: [], measured: [] },
        ],
        tracked: [fileA.value],
        nestedRepositories: [],
        generated: [{ files: ["src"], outsideParty: "openapi" }],
        excluded: [],
        fixtures: [],
        vendored: [],
        vendoredEdits: { readers: [], files: [] },
      };

      const measurement = mapPlaceToMeasurement({
        measurements: createMeasurementIndex({ measurements, engines: ENGINES }),
        reached: { ...AT_FILE_A, file: fileA.value },
      });

      expect(measurement).toBe(expected);
    },
  );

  it("says gone for a file when only files under a folder of its name are tracked", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const innerFile = createRepoPath("src/a.ts/inner.ts");
    assert(innerFile.outcome === "ok");

    const beneath = innerFile.value;

    const measurement = mapPlaceToMeasurement({
      measurements: createMeasurementIndex({
        measurements: {
          runs: [createEslintRun({ selected: [CAST], measured: [{ check: CAST, file: beneath }] })],
          tracked: [beneath],
          nestedRepositories: [],
          generated: [],
          excluded: [],
          fixtures: [],
          vendored: [],
          vendoredEdits: { readers: [], files: [] },
        },
        engines: ENGINES,
      }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("gone");
  });

  it("says not-run when there are no runs", () => {
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const measurement = mapPlaceToMeasurement({
      measurements: createRunsIndex({ tracked: [fileA.value, fileB.value], runs: [] }),
      reached: { ...AT_FILE_A, file: fileA.value },
    });

    expect(measurement).toBe("not-run");
  });
});
