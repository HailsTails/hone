import { compareCodeUnits } from "../../code-unit-order.ts";
import type { PaidDebt, StaleReason, StaleRecord } from "../answering/answering.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { mapPlacedRecordsToDebts, type PlacedDebt } from "../hone-records/placed-debt.ts";

export type PrunedReason = "paid" | "forfeited" | StaleReason;

export type PrunableDebt = PlacedDebt & { readonly reason: PrunedReason };

const mapPlacedToPrunableDebts = (request: {
  readonly placed: readonly PlacedRecord[];
  readonly reason: PrunedReason;
}): readonly PrunableDebt[] =>
  mapPlacedRecordsToDebts(request.placed).map((placedDebt) => ({
    ...placedDebt,
    reason: request.reason,
  }));

const placeOrder = (request: {
  readonly left: PrunableDebt;
  readonly right: PrunableDebt;
}): number => {
  const byFile = compareCodeUnits({
    left: request.left.place.file,
    right: request.right.place.file,
  });
  return byFile === 0 ? request.left.place.index - request.right.place.index : byFile;
};

export const createPrunableDebt = (request: {
  readonly paid: readonly PaidDebt[];
  readonly stale: readonly StaleRecord[];
  readonly forfeited: readonly PlacedRecord[];
}): readonly PrunableDebt[] =>
  [
    ...mapPlacedToPrunableDebts({
      placed: request.paid.map((paid) => paid.debt),
      reason: "paid",
    }),
    ...request.stale.flatMap((stale) =>
      stale.reason === "miscounted"
        ? []
        : mapPlacedToPrunableDebts({ placed: [stale.placed], reason: stale.reason }),
    ),
    ...mapPlacedToPrunableDebts({ placed: request.forfeited, reason: "forfeited" }),
  ].toSorted((left, right) => placeOrder({ left, right }));
