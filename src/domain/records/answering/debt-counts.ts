import { checkAddressTextOf } from "../../language-layer/check-address-text.ts";
import type { HeldCheck } from "../../language-layer/rule-content.ts";
import type { PlacedRecord, RecordPlace, StatedDebt } from "../hone-records/hone-record.ts";
import { type MeasurementIndex, mapPlaceToMeasurement } from "../measurement/measured-at.ts";
import { type FindingCounts, mapPlacesToFindingCount } from "./finding-counts.ts";
import { placesReachedBy } from "./record-reach.ts";

export type DebtCount = {
  readonly place: RecordPlace;
  readonly debt: StatedDebt;
  readonly answered: number;
};

export type OverCountedDebt = DebtCount & {
  readonly reason: "over-counted";
  readonly recorded: number;
};

type CreditedDebt = { readonly place: RecordPlace; readonly debt: StatedDebt };

const mapPlacedToStatedDebt = ({ place, record }: PlacedRecord): readonly CreditedDebt[] => {
  if (record.kind !== "debt") return [];
  const { holding } = record;
  return holding.held === "stated" ? [{ place, debt: { ...record, holding } }] : [];
};

type CountedChecks = {
  readonly checks: readonly HeldCheck<"recipes">[];
  readonly measurements: MeasurementIndex;
  readonly counts: FindingCounts;
};

const createDebtCount = (
  request: CountedChecks & { readonly credited: CreditedDebt },
): readonly DebtCount[] => {
  const { credited, measurements } = request;
  const reached = placesReachedBy({ checks: request.checks, record: credited.debt });
  const measured = reached.every(
    (place) => mapPlaceToMeasurement({ measurements, reached: place }) === "measured",
  );
  if (reached.length === 0 || !measured) return [];
  const answered = mapPlacesToFindingCount({
    counts: request.counts,
    places: reached.map(({ check, file }) => ({
      check: checkAddressTextOf({ check }),
      file,
    })),
  });
  return [{ ...credited, answered }];
};

export const createDebtCounts = (
  request: CountedChecks & { readonly credited: readonly PlacedRecord[] },
): readonly DebtCount[] =>
  request.credited
    .flatMap(mapPlacedToStatedDebt)
    .flatMap((credited) => createDebtCount({ ...request, credited }));

export const mapDebtCountsToOverCounted = (request: {
  readonly counts: readonly DebtCount[];
}): readonly OverCountedDebt[] =>
  request.counts.flatMap((count) => {
    const recorded = count.debt.findings;
    return recorded !== undefined && count.answered < recorded
      ? [{ ...count, reason: "over-counted", recorded }]
      : [];
  });
