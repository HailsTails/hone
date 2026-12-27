import { gatheredOutcomes, listedOutcome } from "../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../domain/repository/changed-files.ts";
import { type CheckedTree, typescriptFilesOf } from "../../../domain/repository/checked-tree.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { VENDORED_CHANGES_WITHOUT_BASE } from "../../../domain/repository/vendored-changes.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { AnsweredFile, ProjectionEntry } from "../../../domain/runner/checks-run-report.ts";
import type { AssessingRun } from "../../../domain/settings/assessment.ts";
import type { Conventions } from "../../../domain/settings/conventions.ts";
import type { EslintConfigLookupChoice } from "../../../domain/settings/settings-file.ts";
import type {
  LoadedEngine,
  NamedEngineFailure,
  NamedEngineLocation,
  NamedEnginePort,
} from "../../ports/engine/engine-port.ts";
import type {
  EngineCheck,
  NamedEngineMeasurement,
  NamedEngineRun,
  NamedEngineRunRequest,
  NamedWalkerRunRequest,
} from "../../ports/engine/engine-run.ts";
import type { RunnerLocation } from "../../ports/engine/runner-location.ts";
import type { ProjectionKind } from "../../ports/settings/settings-file-format.ts";
import { mapRunToGeneratedScope } from "./generated-scope.ts";
import { mapRequestToJudgedRequest } from "./judged-request.ts";
import { mapRunToJudgedRun } from "./judging-convention.ts";

export type EngineSettings = {
  readonly selection: { readonly selected: readonly { readonly binding: CheckBinding }[] };
  readonly eslintConfigLookup: EslintConfigLookupChoice;
  readonly conventions: Conventions;
};

type EnginesRequest = Omit<RunnerLocation, "engine"> & {
  readonly settings: EngineSettings;
  readonly repoRoot: AbsolutePath;
  readonly tree: CheckedTree;
  readonly checks: readonly EngineCheck[];
  readonly answered: readonly AnsweredFile[];
  readonly typedChecks?: AssessingRun | undefined;
  readonly readChangedFiles: NamedEngineRunRequest["readChangedFiles"];
};

export type NamedEnginesRequest = EnginesRequest & {
  readonly engine: NamedEnginePort;
  readonly settings: EngineSettings & { readonly eslintProjectionKind: ProjectionKind };
  readonly readVendoredChanges: NamedWalkerRunRequest["readVendoredChanges"];
};

export const mapEnginesRequestToRunRequest = (
  request: Pick<
    EnginesRequest,
    | "repoRoot"
    | "installRoot"
    | "tree"
    | "settings"
    | "checks"
    | "answered"
    | "readChangedFiles"
    | "typedChecks"
  >,
): NamedEngineRunRequest => ({
  repoRoot: request.repoRoot,
  installRoot: request.installRoot,
  files: typescriptFilesOf({ tracked: request.tree.tracked }),
  trackedPaths: request.tree.tracked,
  uncheckedPaths: request.tree.unchecked,
  bindings: request.settings.selection.selected.map(({ binding }) => binding),
  typedChecks: request.typedChecks,
  checks: request.checks,
  answered: request.answered,
  declaredConfigRoots: request.tree.declaredConfigRoots,
  declaredConfigLookup:
    request.settings.eslintConfigLookup.lookup === "declared"
      ? request.settings.eslintConfigLookup.value
      : undefined,
  testFiles: request.settings.conventions.testFiles,
  layers: request.settings.conventions.layers,
  generated: request.settings.conventions.generated,
  fixtures: request.settings.conventions.fixtures,
  readChangedFiles: request.readChangedFiles,
});

type CallEngine<Value> = {
  readonly call: (
    location: RunnerLocation,
    request: NamedEngineRunRequest,
  ) => Promise<Result<Value, NamedEngineFailure>>;
};

const runSelectedEngines = async <Value>(
  request: Omit<RunnerLocation, "engine"> &
    CallEngine<Value> & { readonly engineRequest: NamedEngineRunRequest },
): Promise<Result<readonly Value[], NamedEngineFailure>> => {
  const { engineRequest } = request;
  const selected = new Set(engineRequest.bindings.map(({ engine }) => engine));
  const { installRoot, moduleExtension, modules, path } = request;
  const outcomes = await Promise.all(
    [...selected].map(async (engine) => {
      const outcome = await request.call(
        { installRoot, moduleExtension, modules, path, engine },
        engineRequest,
      );
      return listedOutcome({ outcome });
    }),
  );
  return gatheredOutcomes({ outcomes });
};

type NamedLoadedEngine = {
  readonly name: EngineId;
  readonly engine: LoadedEngine;
};

type LoadedEngines = {
  readonly engines: readonly NamedLoadedEngine[];
  readonly engineRequest: NamedEngineRunRequest;
};

export type RunLoadedEngine = (
  request: NamedLoadedEngine & { readonly run: NamedEngineRunRequest },
) => Promise<Result<NamedEngineMeasurement, NamedEngineFailure>>;

const mapLocationToEngineLocation = (
  request: Pick<NamedEnginesRequest, "settings" | "readVendoredChanges"> & {
    readonly location: RunnerLocation;
  },
): NamedEngineLocation => {
  const { location } = request;
  switch (location.engine) {
    case "eslint":
      return {
        ...location,
        engine: "eslint",
        projectionKind: request.settings.eslintProjectionKind,
      };
    case "walker":
      return {
        ...location,
        engine: "walker",
        readVendoredChanges: request.readVendoredChanges,
      };
    case "oxlint":
      return { ...location, engine: "oxlint" };
  }
};

const loadNamedEngines = async (
  request: NamedEnginesRequest,
): Promise<Result<LoadedEngines, NamedEngineFailure>> => {
  const engineRequest = mapEnginesRequestToRunRequest(request);
  const engines = await runSelectedEngines({
    ...request,
    engineRequest,
    call: async (location): Promise<Result<NamedLoadedEngine, NamedEngineFailure>> => {
      const loaded = await request.engine.load(
        mapLocationToEngineLocation({ location, ...request }),
      );
      return loaded.outcome === "failed"
        ? loaded
        : { outcome: "ok", value: { name: location.engine, engine: loaded.value } };
    },
  });
  return engines.outcome === "failed"
    ? engines
    : { outcome: "ok", value: { engines: engines.value, engineRequest } };
};

const projectLoadedEngines = async ({
  engines,
  engineRequest,
}: LoadedEngines): Promise<Result<readonly ProjectionEntry[], NamedEngineFailure>> =>
  gatheredOutcomes({
    outcomes: await Promise.all(engines.map(({ engine }) => engine.project(engineRequest))),
  });

const mapMeasurementToCompared = (request: {
  readonly measurement: NamedEngineMeasurement;
  readonly outputs: readonly RepoPath[];
}): NamedEngineMeasurement => {
  const { measurement, outputs } = request;
  return measurement.report.projection === "none" || outputs.length === 0
    ? measurement
    : { ...measurement, report: { ...measurement.report, comparedOutputs: outputs } };
};

export const runProjectedEngines = async (
  request: NamedEnginesRequest & { readonly runEngine: RunLoadedEngine },
): Promise<Result<readonly NamedEngineMeasurement[], NamedEngineFailure>> => {
  const loaded = await loadNamedEngines(request);
  if (loaded.outcome === "failed") return loaded;
  const projected = await projectLoadedEngines(loaded.value);
  if (projected.outcome === "failed") return projected;

  const { engines, engineRequest } = loaded.value;
  const outputs = projected.value.map(({ file }) => file);
  const judged = mapRequestToJudgedRequest({ engineRequest, outputs });
  const tracked = new Set(engineRequest.trackedPaths);
  const trackedOutputs = projected.value
    .filter((output) => output.kind === "write" && tracked.has(output.file))
    .map((output) => output.file);
  return gatheredOutcomes({
    outcomes: await Promise.all(
      engines.map(async (engine) => {
        const run =
          engine.name === "walker"
            ? { ...judged, uncheckedPaths: [...judged.uncheckedPaths, ...trackedOutputs] }
            : judged;
        const outcome = await request.runEngine({ ...engine, run });
        return listedOutcome({
          outcome:
            outcome.outcome === "failed"
              ? outcome
              : {
                  outcome: "ok",
                  value: mapMeasurementToCompared({
                    measurement: {
                      ...outcome.value,
                      report: mapRunToGeneratedScope({ run: outcome.value.report, requested: run }),
                    },
                    outputs,
                  }),
                },
        });
      }),
    ),
  });
};

export const runLoadedEngine: RunLoadedEngine = async ({ engine, run }) => {
  const outcome = await engine.run(run);
  return outcome.outcome === "failed"
    ? outcome
    : { outcome: "ok", value: { report: outcome.value, unappliedSlices: [] } };
};

export const runNamedEngines = async (
  request: NamedEnginesRequest,
): Promise<Result<readonly NamedEngineRun[], NamedEngineFailure>> => {
  const measured = await runProjectedEngines({ ...request, runEngine: runLoadedEngine });
  return measured.outcome === "failed"
    ? measured
    : {
        outcome: "ok",
        value: measured.value.map(({ report }) =>
          mapRunToJudgedRun({
            run: report,
            checks: request.settings.selection.selected.map(({ binding }) => binding),
            conventions: request.settings.conventions,
          }),
        ),
      };
};

export type NamedProjectionRequest = Omit<
  NamedEnginesRequest,
  "readChangedFiles" | "readVendoredChanges"
>;

export const projectNamedEngines = async (
  request: NamedProjectionRequest,
): Promise<Result<readonly ProjectionEntry[], NamedEngineFailure>> => {
  const loaded = await loadNamedEngines({
    ...request,
    readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
  });
  if (loaded.outcome === "failed") return loaded;
  const projected = await projectLoadedEngines(loaded.value);
  if (projected.outcome === "failed") return projected;
  const { engines, engineRequest } = loaded.value;
  const outputs = projected.value.map(({ file }) => file);
  const judged = mapRequestToJudgedRequest({ engineRequest, outputs });
  return judged.files.length === engineRequest.files.length
    ? projected
    : projectLoadedEngines({ engines, engineRequest: judged });
};
