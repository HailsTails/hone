import type { RecordRepointing } from "../hone-records/records-edit.ts";
import type { PruneOutcome } from "./prune-outcome.ts";
import type { RecordedDebtEffects } from "./recorded-debt-effects.ts";

export type RecordsChange = "changed" | "unchanged";

export const mapRecordedDebtToRecordsChange = (
  request: Pick<RecordedDebtEffects, "outcomes" | "recounted"> & {
    readonly moved: readonly RecordRepointing[];
  },
): RecordsChange =>
  request.moved.length > 0 ||
  request.recounted.length > 0 ||
  request.outcomes.some(({ effect }) => effect === "recorded")
    ? "changed"
    : "unchanged";

export const mapPruneOutcomeToRecordsChange = (outcome: PruneOutcome): RecordsChange =>
  outcome.debts.removed.length > 0 ||
  outcome.debts.recounted.length > 0 ||
  outcome.records.length > 0 ||
  outcome.excludes.length > 0 ||
  outcome.fixtures.length > 0
    ? "changed"
    : "unchanged";
