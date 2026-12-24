import { compareCodeUnits } from "../../code-unit-order.ts";
import type { RunReport } from "../../report/run-report.ts";
import type { StaleReason } from "../answering/answering.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { mapPlacedRecordsToDebts, type PlacedDebt } from "../hone-records/placed-debt.ts";

export type PrunedReason = "paid" | "forfeited" | StaleReason;

export type PrunableDebt = PlacedDebt & { readonly reason: PrunedReason };

const createPrunableDebts = (request: {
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

export const prunableDebtOf = (request: {
  readonly report: Pick<RunReport, "paid" | "stale" | "forfeited">;
}): readonly PrunableDebt[] =>
  [
    ...createPrunableDebts({
      placed: request.report.paid.map((paid) => paid.debt),
      reason: "paid",
    }),
    ...request.report.stale.flatMap((stale) =>
      stale.kind === "record" && stale.record.reason !== "over-counted"
        ? createPrunableDebts({ placed: [stale.record.placed], reason: stale.record.reason })
        : [],
    ),
    ...createPrunableDebts({ placed: request.report.forfeited, reason: "forfeited" }),
  ].toSorted((left, right) => placeOrder({ left, right }));
