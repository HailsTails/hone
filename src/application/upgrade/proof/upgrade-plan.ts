import {
  createHeldChecks,
  createRuleContent,
} from "../../../domain/language-layer/rule-content.ts";
import { recordsTextOf } from "../../../domain/records/hone-records/records-edit.ts";
import {
  type ClauseChecks,
  createClauseChecks,
} from "../../../domain/records/upgrade/clause-checks.ts";
import {
  type AuthorisedClauseCheck,
  createMappedRecords,
  type RecordLine,
  type MappedRecords,
  type MappedRecordsDocument,
  type RecordInput,
} from "../../../domain/records/upgrade/records-mapping.ts";
import {
  mapSelectionToVersionTwo,
  mapSelectionToConfinedPackages,
} from "../../../domain/records/upgrade/selection-mapping.ts";
import type { UpgradeRefusal } from "../../../domain/records/upgrade/upgrade-refusal.ts";
import type { UpgradeCatalogue } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { clauseAddressText } from "../../../domain/rule-set/clause-address.ts";
import type { ProjectionEntry } from "../../../domain/runner/checks-run-report.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/selection/selection-file.ts";
import type {
  SettingsFileFormat,
  VersionTwoSettingsFile,
} from "../../ports/settings/settings-file-format.ts";
import type { PlanRefusal, ProjectionFailure } from "../../ports/upgrade/plan-refusal.ts";
import type { RecordAnswered } from "../../ports/upgrade/record-answer-oracle.ts";
import type { VersionOneReading } from "../../ports/upgrade/version-one-reading.ts";
import { reachBeyondEntriesOf } from "../mapping/written-reach.ts";
import { createWrittenSettingsFile } from "../mapping/written-settings.ts";
import { recordInputsOf } from "../record-answers/record-inputs.ts";
import type { PlannedRepoFile } from "./planned-repo-file.ts";

export type PlannedProjection = {
  readonly entries: readonly ProjectionEntry[];
  readonly projections: readonly PlannedRepoFile[];
};

export type ProjectionFilesOf = (request: {
  readonly settings: VersionTwoSettingsFile;
  readonly documents: readonly MappedRecordsDocument[];
}) => Promise<Result<PlannedProjection, ProjectionFailure>>;

export type UpgradePlan = {
  readonly inputs: readonly RecordInput[];
  readonly lines: readonly RecordLine[];
  readonly files: readonly PlannedRepoFile[];
  readonly projected: readonly PlannedRepoFile[];
  readonly projectionEntries: readonly ProjectionEntry[];
};

export type UpgradePlanRequest = {
  readonly reading: VersionOneReading;
  readonly answered: readonly RecordAnswered[];
  readonly catalogues: readonly UpgradeCatalogue[];
  readonly projectionFilesOf: ProjectionFilesOf;
  readonly settingsFormat: Pick<SettingsFileFormat, "textOf">;
  readonly settingsFile: RepoPath;
  readonly recordsFolder: RepoPath;
};

type MappedVersionTwo = {
  readonly settings: VersionTwoSettingsFile;
  readonly records: MappedRecords;
};

const mapInputsToVersionTwo = (request: {
  readonly recordsFolder: RepoPath;
  readonly selection: ConsumerSelectionFile;
  readonly clauseChecks: ClauseChecks<AuthorisedClauseCheck>;
  readonly inputs: readonly RecordInput[];
}): Result<MappedVersionTwo, PlanRefusal> => {
  const selection = mapSelectionToVersionTwo({
    selection: request.selection,
    clauseChecks: request.clauseChecks,
  });
  const confined = mapSelectionToConfinedPackages({ selection: request.selection });
  const records = createMappedRecords({
    recordsFolder: request.recordsFolder,
    inputs: request.inputs,
    clauseChecks: request.clauseChecks,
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
          settings: createWrittenSettingsFile(selection.value),
          records: records.value,
        },
      }
    : { outcome: "failed", error: { kind: "mapping-refused", refusals } };
};

const recordFilesOf = (request: {
  readonly documents: readonly MappedRecordsDocument[];
}): readonly PlannedRepoFile[] =>
  request.documents.map(({ file, version, records }) => ({
    file,
    text: recordsTextOf({ document: { version, records } }),
  }));

export const createUpgradePlan = async (
  request: UpgradePlanRequest,
): Promise<Result<UpgradePlan, PlanRefusal>> => {
  const inputs = recordInputsOf({ heads: request.reading.heads, answered: request.answered });
  if (inputs.outcome === "failed") {
    return inputs;
  }
  const content = createRuleContent({ catalogues: request.catalogues });
  const held = createHeldChecks({ catalogues: request.catalogues });
  if (held.outcome === "failed") {
    return { outcome: "failed", error: { kind: "mapping-refused", refusals: [held.error] } };
  }
  const mapped = mapInputsToVersionTwo({
    recordsFolder: request.recordsFolder,
    selection: request.reading.selection,
    clauseChecks: createClauseChecks({
      clauses: request.catalogues.flatMap(({ versionOneClauses }) => versionOneClauses),
      checks: held.value,
    }),
    inputs: inputs.value,
  });
  if (mapped.outcome === "failed") {
    return mapped;
  }
  const { settings, records } = mapped.value;
  const { documents, lines } = records;
  const beyond = reachBeyondEntriesOf({
    written: documents.flatMap(({ records: written }) => written),
    inputs: inputs.value,
    content,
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
          text: request.settingsFormat.textOf({ settings }),
        },
        ...recordFilesOf({ documents }),
      ],
      projected: projected.value.projections,
      projectionEntries: projected.value.entries,
    },
  };
};
