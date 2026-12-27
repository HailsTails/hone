import {
  type CheckAddressText,
  mapCheckToAddressText,
} from "../../language-layer/check-address-text.ts";
import type { CheckEngines } from "../../language-layer/rule-content.ts";
import { exclusionOf } from "../../repository/exclusion.ts";
import { mapPathToFixturePlace } from "../../repository/fixture-files.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { mapNameToVendoredPlace } from "../../repository/vendored-files.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { CheckMeasurement } from "../../runner/check-observations.ts";
import type { GeneratedFiles } from "../../settings/conventions.ts";
import type { FolderFixtures } from "../../settings/folder-fixtures.ts";
import { mapPairToGeneratedScope } from "../../settings/generated.ts";
import type { VendoredFolder } from "../../settings/vendored.ts";
import type { ReachedPlace } from "../hone-records/record-reach.ts";

export type RunMeasurement = {
  readonly engine: EngineId;
  readonly selected: readonly CheckAddressText[];
  readonly generatedReaders: readonly CheckAddressText[];
  readonly measured: readonly CheckMeasurement[];
  readonly inapplicable: readonly CheckMeasurement[];
};

export type VendoredEdits = {
  readonly readers: readonly CheckAddressText[];
  readonly files: readonly RepoPath[];
};

export type RunMeasurements = {
  readonly runs: readonly RunMeasurement[];
  readonly tracked: readonly RepoPath[];
  readonly excluded: readonly RepoPath[];
  readonly fixtures: readonly FolderFixtures[];
  readonly vendored: readonly VendoredFolder[];
  readonly generated: readonly GeneratedFiles[];
  readonly nestedRepositories: readonly RepoPath[];
  readonly vendoredEdits: VendoredEdits;
};

export type Measurement =
  | "measured"
  | "not-measured"
  | "not-run"
  | "inapplicable"
  | "gone"
  | "excluded"
  | "fixture"
  | "vendored"
  | "generated"
  | "nested-repository";

type FilesByCheck = ReadonlyMap<CheckAddressText, ReadonlySet<string>>;

type IndexedRun = {
  readonly engine: EngineId;
  readonly selected: ReadonlySet<CheckAddressText>;
  readonly generatedReaders: ReadonlySet<CheckAddressText>;
  readonly measured: FilesByCheck;
  readonly inapplicable: FilesByCheck;
};

export type MeasurementIndex = {
  readonly runs: readonly IndexedRun[];
  readonly engines: MeasuredEngines;
  readonly tracked: ReadonlySet<string>;
  readonly excluded: readonly RepoPath[];
  readonly fixtures: readonly FolderFixtures[];
  readonly vendored: readonly VendoredFolder[];
  readonly generated: readonly GeneratedFiles[];
  readonly nestedRepositories: readonly RepoPath[];
  readonly vendoredEdits: VendoredEdits;
};

const mapPairsToFilesByCheck = (pairs: readonly CheckMeasurement[]): FilesByCheck =>
  new Map(
    [...Map.groupBy(pairs, ({ check }) => check)].map(([address, grouped]) => [
      address,
      new Set(grouped.map((pair) => pair.file)),
    ]),
  );

const createIndexedRun = (request: { readonly run: RunMeasurement }): IndexedRun => ({
  engine: request.run.engine,
  selected: new Set(request.run.selected),
  generatedReaders: new Set(request.run.generatedReaders),
  measured: mapPairsToFilesByCheck(request.run.measured),
  inapplicable: mapPairsToFilesByCheck(request.run.inapplicable),
});

type MeasuredEngines = Pick<CheckEngines, "checkOnEngine">;

export const createMeasurementIndex = (request: {
  readonly measurements: RunMeasurements;
  readonly engines: MeasuredEngines;
}): MeasurementIndex => ({
  runs: request.measurements.runs.map((run) => createIndexedRun({ run })),
  engines: request.engines,
  tracked: new Set(request.measurements.tracked),
  excluded: request.measurements.excluded,
  fixtures: request.measurements.fixtures,
  vendored: request.measurements.vendored,
  generated: request.measurements.generated,
  nestedRepositories: request.measurements.nestedRepositories,
  vendoredEdits: request.measurements.vendoredEdits,
});

const mapVendoredPlaceToMeasurement = (request: {
  readonly measurements: Pick<MeasurementIndex, "vendoredEdits">;
  readonly running: readonly IndexedRun[];
  readonly named: CheckAddressText;
  readonly file: RepoPath;
}): Measurement => {
  const { measurements, running, named, file } = request;
  if (running.length === 0) return "not-run";
  if (!measurements.vendoredEdits.readers.includes(named)) return "vendored";
  return measurements.vendoredEdits.files.includes(file) ? "measured" : "inapplicable";
};

export const mapPlaceToMeasurement = (request: {
  readonly measurements: MeasurementIndex;
  readonly reached: ReachedPlace;
}): Measurement => {
  const { measurements, reached } = request;
  const { check, file } = reached;
  const named = mapCheckToAddressText({ check });
  const running = measurements.runs.filter(
    (run) =>
      run.selected.has(named) &&
      measurements.engines.checkOnEngine({
        ruleSet: check.symptom.ruleSet,
        check: named,
        engine: run.engine,
      }).outcome === "ok",
  );
  if (exclusionOf({ path: file, excluded: measurements.excluded }) === "excluded") {
    return "excluded";
  }
  if (exclusionOf({ path: file, excluded: measurements.nestedRepositories }) === "excluded") {
    return "nested-repository";
  }
  if (mapNameToVendoredPlace({ name: file, vendored: measurements.vendored }) === "vendored") {
    return mapVendoredPlaceToMeasurement({ measurements, running, named, file });
  }
  if (mapPathToFixturePlace({ path: file, fixtures: measurements.fixtures }) === "fixture") {
    return "fixture";
  }
  if (!measurements.tracked.has(file)) {
    return "gone";
  }
  if (running.length === 0) {
    return "not-run";
  }
  if (
    running.some(
      (run) =>
        mapPairToGeneratedScope({
          readers: run.generatedReaders,
          generated: measurements.generated,
          check: named,
          file,
        }) === "generated",
    )
  ) {
    return "generated";
  }
  if (running.some((run) => run.measured.get(named)?.has(file) === true)) return "measured";
  return running.every((run) => run.inapplicable.get(named)?.has(file) === true)
    ? "inapplicable"
    : "not-measured";
};
