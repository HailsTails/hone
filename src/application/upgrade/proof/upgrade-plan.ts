import {
  createMappedRecords,
  type RecordLine,
  type MappedRecords,
  type MappedRecordsDocument,
  type RecordInput,
} from "../../../domain/records/upgrade/records-mapping.ts";
import { mapSelectionToConfinedPackages } from "../../../domain/records/upgrade/selection-mapping.ts";
import { mapSelectionToCheckSettings } from "../../../domain/records/upgrade/settings-mapping.ts";
import type {
  UpgradeDrop,
  UpgradeRefusal,
} from "../../../domain/records/upgrade/upgrade-refusal.ts";
import type {
  HeldVersionOneContent,
  VersionOneContent,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { clauseAddressText } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { ProjectionEntry } from "../../../domain/runner/checks-run-report.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/upgrade/selection/selection-file.ts";
import type { RecordsFormat } from "../../ports/records/records-format.ts";
import type { CarriedEntry } from "../../ports/records/written-records.ts";
import type {
  SettingsFileFormat,
  VersionTwoSettingsFile,
} from "../../ports/settings/settings-file-format.ts";
import type { PlanRefusal, ProjectionFailure } from "../../ports/upgrade/plan-refusal.ts";
import type { RecordAnswered } from "../../ports/upgrade/record-answer-oracle.ts";
import type { VersionOneReading } from "../../ports/upgrade/version-one-reading.ts";
import { mapWrittenToReachBeyondEntries } from "../mapping/written-reach.ts";
import { createWrittenSettingsFile } from "../mapping/written-settings.ts";
import { recordInputsOf } from "../record-answers/record-inputs.ts";
import type { PlannedRepoFile } from "./planned-repo-file.ts";

export type PlannedProjection = {
  readonly entries: readonly ProjectionEntry[];
  readonly projections: readonly PlannedRepoFile[];
};

export type ProjectionFilesOf = (request: {
  readonly settings: VersionTwoSettingsFile;
  readonly documents: readonly MappedRecordsDocument<CarriedEntry>[];
}) => Promise<Result<PlannedProjection, ProjectionFailure>>;

export type UpgradePlan = {
  readonly inputs: readonly RecordInput<CarriedEntry>[];
  readonly lines: readonly RecordLine[];
  readonly files: readonly PlannedRepoFile[];
  readonly projected: readonly PlannedRepoFile[];
  readonly projectionEntries: readonly ProjectionEntry[];
  readonly drops: readonly UpgradeDrop[];
};

export type UpgradePlanRequest = {
  readonly reading: VersionOneReading;
  readonly answered: readonly RecordAnswered[];
  readonly versionOne: Pick<VersionOneContent, "held">;
  readonly projectionFilesOf: ProjectionFilesOf;
  readonly settingsFormat: Pick<SettingsFileFormat, "mapSettingsToDocument" | "mapDocumentToText">;
  readonly recordsFormat: RecordsFormat;
  readonly settingsFile: RepoPath;
  readonly recordsFolder: RepoPath;
};

type MappedVersionTwo = {
  readonly settings: VersionTwoSettingsFile;
  readonly drops: readonly UpgradeDrop[];
  readonly records: MappedRecords<CarriedEntry>;
};

const mapInputsToVersionTwo = (request: {
  readonly recordsFolder: RepoPath;
  readonly selection: ConsumerSelectionFile;
  readonly versionOne: Pick<HeldVersionOneContent<"correctUses">, "clauseChecks">;
  readonly inputs: readonly RecordInput<CarriedEntry>[];
}): Result<MappedVersionTwo, PlanRefusal> => {
  const selection = mapSelectionToCheckSettings({
    selection: request.selection,
    versionOne: request.versionOne,
  });
  const confined = mapSelectionToConfinedPackages({ selection: request.selection });
  const records = createMappedRecords({
    recordsFolder: request.recordsFolder,
    inputs: request.inputs,
    versionOne: request.versionOne,
    confinedOutsideDependencies: confined.packages,
  });
  const refusals: readonly UpgradeRefusal[] = [
    ...(selection.outcome === "failed" ? selection.error : []),
    ...(confined.confined === "unreadable"
      ? confined.clauses.map((clause): UpgradeRefusal => ({
          kind: "confined-packages-unreadable",
          clause: clauseAddressText({ address: clause }),
        }))
      : []),
    ...(records.outcome === "failed" ? records.error : []),
  ];
  return selection.outcome === "ok" && records.outcome === "ok" && refusals.length === 0
    ? {
        outcome: "ok",
        value: {
          settings: createWrittenSettingsFile(selection.value.settings),
          drops: selection.value.drops,
          records: records.value,
        },
      }
    : { outcome: "failed", error: { kind: "mapping-refused", refusals } };
};

const mapDocumentsToRecordFiles = (request: {
  readonly documents: readonly MappedRecordsDocument<CarriedEntry>[];
  readonly recordsFormat: RecordsFormat;
}): readonly PlannedRepoFile[] =>
  request.documents.map((document) => {
    const { file, document: written } = request.recordsFormat.mapUpgradedToWritten({ document });
    return { file, text: request.recordsFormat.mapDocumentToText({ document: written }) };
  });

export const createUpgradePlan = async (
  request: UpgradePlanRequest,
): Promise<Result<UpgradePlan, PlanRefusal>> => {
  const inputs = recordInputsOf({ heads: request.reading.heads, answered: request.answered });
  if (inputs.outcome === "failed") {
    return inputs;
  }
  const { held } = request.versionOne;
  if (held.outcome === "failed") {
    return { outcome: "failed", error: { kind: "mapping-refused", refusals: [held.error] } };
  }
  const mapped = mapInputsToVersionTwo({
    recordsFolder: request.recordsFolder,
    selection: request.reading.selection,
    versionOne: held.value,
    inputs: inputs.value,
  });
  if (mapped.outcome === "failed") {
    return mapped;
  }
  const { settings, drops, records } = mapped.value;
  const { documents, lines } = records;
  const beyond = mapWrittenToReachBeyondEntries({
    written: documents.flatMap(({ records: written }) => written),
    inputs: inputs.value,
    clauseChecks: held.value.clauseChecks,
  });
  if (beyond.length > 0) {
    return { outcome: "failed", error: { kind: "reach-beyond-entries", records: beyond } };
  }
  const projected = await request.projectionFilesOf({ settings, documents });
  if (projected.outcome === "failed") {
    return projected;
  }
  return {
    outcome: "ok",
    value: {
      inputs: inputs.value,
      lines,
      files: [
        {
          file: request.settingsFile,
          text: request.settingsFormat.mapDocumentToText({
            document: request.settingsFormat.mapSettingsToDocument({
              settings,
              stated: request.reading.stated,
            }),
            layoutText: request.reading.layoutText,
          }),
        },
        ...mapDocumentsToRecordFiles({ documents, recordsFormat: request.recordsFormat }),
      ],
      projected: projected.value.projections,
      projectionEntries: projected.value.entries,
      drops,
    },
  };
};
