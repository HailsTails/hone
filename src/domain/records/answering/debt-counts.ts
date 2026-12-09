import {
  type CheckAddressText,
  checkAddressTextOf,
} from "../../language-layer/check-address-text.ts";
import type { HeldCheck } from "../../language-layer/rule-content.ts";
import type { Debt, PlacedRecord, RecordPlace } from "../hone-records/hone-record.ts";
import { type MeasurementIndex, mapPlaceToMeasurement } from "../measurement/measured-at.ts";
import { type FindingCounts, mapPlacesToFindingCount } from "./finding-counts.ts";
import { placesReachedBy } from "./record-reach.ts";

export type CheckCount = {
  readonly check: CheckAddressText;
  readonly answered: number;
  readonly inlineExceptions: number;
};

export type DebtCount = {
  readonly place: RecordPlace;
  readonly debt: Debt;
  readonly answered: number;
  readonly inlineExceptions: number;
  readonly checks: readonly CheckCount[];
};

export type OverCountedDebt = Omit<DebtCount, "checks"> & {
  readonly reason: "over-counted";
  readonly recorded: number;
};

type CreditedDebt = { readonly place: RecordPlace; readonly debt: Debt };

const mapPlacedToCreditedDebt = ({ place, record }: PlacedRecord): readonly CreditedDebt[] =>
  record.kind === "debt" ? [{ place, debt: record }] : [];

type CountedChecks = {
  readonly checks: readonly HeldCheck<"recipes">[];
  readonly measurements: MeasurementIndex;
  readonly counts: FindingCounts;
  readonly held: FindingCounts;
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
  const places = reached.map(({ check, file }) => ({ check: checkAddressTextOf({ check }), file }));
  const answered = mapPlacesToFindingCount({ counts: request.counts, places });
  const inlineExceptions = mapPlacesToFindingCount({ counts: request.held, places });
  const checks = [...Map.groupBy(places, ({ check }) => check)].map(
    ([check, reachedByCheck]): CheckCount => ({
      check,
      answered: mapPlacesToFindingCount({ counts: request.counts, places: reachedByCheck }),
      inlineExceptions: mapPlacesToFindingCount({ counts: request.held, places: reachedByCheck }),
    }),
  );
  return [{ ...credited, answered, inlineExceptions, checks }];
};

export const createDebtCounts = (
  request: CountedChecks & { readonly credited: readonly PlacedRecord[] },
): readonly DebtCount[] =>
  request.credited
    .flatMap(mapPlacedToCreditedDebt)
    .flatMap((credited) => createDebtCount({ ...request, credited }));

export const mapDebtCountsToOverCounted = (request: {
  readonly counts: readonly DebtCount[];
}): readonly OverCountedDebt[] =>
  request.counts.flatMap((count) => {
    const recorded = count.debt.findings;
    const { place, debt, answered, inlineExceptions } = count;
    return recorded !== undefined && answered < recorded
      ? [{ place, debt, answered, inlineExceptions, reason: "over-counted", recorded }]
      : [];
  });
