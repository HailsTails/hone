import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import { createClauseChecks } from "../../../domain/records/upgrade/clause-checks.ts";
import { mapSelectionToCheckSettings } from "../../../domain/records/upgrade/settings-mapping.ts";
import type { UpgradeCatalogue } from "../../../domain/records/upgrade/version-one-clauses.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../domain/repository/changed-files.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import type { NamedEngineMeasurement, NamedEngineRun } from "../../ports/engine/engine-run.ts";
import type { LoadFailureDetail } from "../../ports/report/load-failure-detail.ts";
import type {
  EngineFindings,
  EnginePass,
  EnginePassFailure,
} from "../../ports/upgrade/engine-pass.ts";
import type {
  CheckedVersionOneProjection,
  MeasureVersionOneProjection,
} from "../../ports/upgrade/version-one-measurement.ts";
import { mapCataloguesToEngineChecks } from "../../run/engines/engine-checks.ts";
import type { NamedEnginesRequest } from "../../run/engines/named-engines-run.ts";
import { runLoadedEngine, runProjectedEngines } from "../../run/engines/named-engines-run.ts";
import {
  type NamedSettingsReading,
  readNamedSettingsFile,
} from "../../run/settings/read-settings.ts";
import { createWrittenSettingsFile } from "../mapping/written-settings.ts";
import {
  mapRecordsToVersionOneAnsweredFiles,
  createVersionOneNames,
  versionOneObservationsOf,
} from "./version-one-observations.ts";

export type NamedVersionOnePassRequest = Omit<
  NamedEnginesRequest,
  "settings" | "checks" | "answered" | "readChangedFiles"
> &
  Pick<Parameters<typeof readNamedSettingsFile>[0], "sources" | "readPiece"> & {
    readonly selected: Parameters<typeof createVersionOneNames>[0]["selected"];
    readonly selection: Parameters<typeof mapSelectionToCheckSettings>[0]["selection"];
    readonly catalogues: readonly UpgradeCatalogue[];
    readonly settingsPath: string;
    readonly loadFailureDetail: LoadFailureDetail;
    readonly measureVersionOne: MeasureVersionOneProjection;
    readonly checkProjection: (
      request: Parameters<EnginePass["findingsFor"]>[0],
    ) => Promise<Result<CheckedVersionOneProjection | undefined, EnginePassFailure>>;
  };

const refused = (detail: string): Result<never, EnginePassFailure> => ({
  outcome: "failed",
  error: { kind: "version-one-run-failed", detail },
});

const createSettings = (
  request: NamedVersionOnePassRequest,
): Result<NamedSettingsReading, EnginePassFailure> => {
  const mapped = mapSelectionToCheckSettings({
    selection: request.selection,
    clauseChecks: createClauseChecks({
      versionOneClauses: request.catalogues.map(({ versionOneClauses }) => versionOneClauses),
      content: createRuleContent({ catalogues: request.catalogues }),
    }),
  });
  if (mapped.outcome === "failed") {
    return refused(
      `version one selection could not be bound to checks: ${mapped.error.map(({ kind }) => kind).join(", ")}`,
    );
  }
  const tool = request.catalogues.find(({ ruleSet }) => ruleSet === TOOL_RULE_SET);
  if (tool === undefined) {
    return refused("Hone's own catalogue is not among the upgrade's catalogues");
  }
  const settings = readNamedSettingsFile({
    ...request,
    catalogue: tool.catalogue,
    path: request.settingsPath,
    file: createWrittenSettingsFile(mapped.value.settings),
  });
  return settings.outcome === "failed"
    ? refused(`could not read the version one check bindings: ${settings.error.kind}`)
    : settings;
};

const mapMeasurementsToProjectionProblem = (request: {
  readonly measurements: readonly NamedEngineMeasurement[];
}): EnginePassFailure | undefined => {
  const unapplied = request.measurements.flatMap(({ unappliedSlices }) => unappliedSlices)[0];
  if (unapplied !== undefined) {
    return { kind: "projection-not-current", file: unapplied, state: "not-applied" };
  }
  const problem = request.measurements
    .map(({ report }) => report)
    .find(
      (
        report,
      ): report is Extract<
        NamedEngineRun,
        {
          readonly projection: Exclude<
            NamedEngineRun["projection"],
            "none" | "current" | "current-with-file"
          >;
        }
      > =>
        report.projection !== "none" &&
        report.projection !== "current" &&
        report.projection !== "current-with-file",
    );
  return problem === undefined
    ? undefined
    : {
        kind: "projection-not-current",
        file: problem.projectionFile,
        state: problem.projection,
      };
};

const readVersionOneFindings = async (
  request: NamedVersionOnePassRequest & Parameters<EnginePass["findingsFor"]>[0],
): Promise<Result<EngineFindings, EnginePassFailure>> => {
  const settings = createSettings(request);
  if (settings.outcome === "failed") return settings;
  const names = createVersionOneNames(request);
  if (names.outcome === "failed") return names;
  const checkedProjection = await request.checkProjection({ records: request.records });
  if (checkedProjection.outcome === "failed") return checkedProjection;
  const checks = mapCataloguesToEngineChecks({ catalogues: request.catalogues });
  if (checks.outcome === "failed") {
    return refused(request.loadFailureDetail({ failure: checks.error }));
  }
  const projection = checkedProjection.value;
  const ran = await runProjectedEngines({
    ...request,
    checks: checks.value,
    settings: settings.value,
    answered: mapRecordsToVersionOneAnsweredFiles({ names: names.value, records: request.records }),
    readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    runEngine: (loaded) =>
      loaded.mechanism === "eslint" && projection !== undefined
        ? request.measureVersionOne({ run: loaded.run, projection })
        : runLoadedEngine(loaded),
  });
  if (ran.outcome === "failed") {
    return refused(request.loadFailureDetail({ failure: ran.error }));
  }
  const problem = mapMeasurementsToProjectionProblem({
    measurements: ran.value,
  });
  return problem === undefined
    ? versionOneObservationsOf({
        names: names.value,
        runs: ran.value.map(({ report }) => ({
          mechanism: report.mechanism,
          coverableKinds: report.coverableKinds,
          hits: report.hits.map(({ ruleSet: _ruleSet, ...hit }) => hit),
          nativeExceptions: report.nativeExceptions.map(
            ({ ruleSet: _ruleSet, ...exception }) => exception,
          ),
        })),
      })
    : { outcome: "failed", error: problem };
};

export const createNamedVersionOneEnginePass = (
  request: NamedVersionOnePassRequest,
): EnginePass => ({
  findingsFor: ({ records }) => readVersionOneFindings({ ...request, records }),
});
