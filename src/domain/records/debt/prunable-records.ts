import type { StaleRecord, UnansweringRecord } from "../answering/answering.ts";
import { mapPlacedRecordToDebt } from "../hone-records/placed-debt.ts";

export const mapStaleToPrunableRecords = (request: {
  readonly stale: readonly StaleRecord[];
}): readonly UnansweringRecord[] =>
  request.stale.flatMap((stale) =>
    stale.reason !== "miscounted" && mapPlacedRecordToDebt(stale.placed) === undefined
      ? [stale]
      : [],
  );
