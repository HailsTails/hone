import type { PruneOutcome } from "../../domain/records/debt/prune-outcome.ts";
import type { RecordedDebtEffects } from "../../domain/records/debt/recorded-debt-effects.ts";
import {
  mapPruneOutcomeToRecordsChange,
  mapRecordedDebtToRecordsChange,
  type RecordsChange,
} from "../../domain/records/debt/records-change.ts";
import type { RecordRepointing } from "../../domain/records/hone-records/records-edit.ts";
import type { ProjectionStep } from "../../domain/runner/projection-step.ts";
import {
  type VersionTwoProjectInput,
  versionTwoProjectedOf,
} from "./version-two-project-command.ts";

export const projectAfterRecords = async (
  request: VersionTwoProjectInput & { readonly change: RecordsChange },
): Promise<ProjectionStep> => {
  if (request.change === "unchanged") return { step: "not-needed" };
  const projected = await versionTwoProjectedOf(request);
  return projected.outcome === "failed"
    ? { step: "failed", failure: projected.error }
    : { step: "projected", writes: projected.value };
};

export const projectAfterRecordedDebt = (
  request: VersionTwoProjectInput & {
    readonly recorded: Pick<RecordedDebtEffects, "outcomes" | "recounted"> & {
      readonly moved: readonly RecordRepointing[];
    };
  },
): Promise<ProjectionStep> => {
  const { recorded, ...input } = request;
  return projectAfterRecords({ ...input, change: mapRecordedDebtToRecordsChange(recorded) });
};

export const projectAfterPrunedDebt = (
  request: VersionTwoProjectInput & { readonly pruned: PruneOutcome },
): Promise<ProjectionStep> => {
  const { pruned, ...input } = request;
  return projectAfterRecords({ ...input, change: mapPruneOutcomeToRecordsChange(pruned) });
};
