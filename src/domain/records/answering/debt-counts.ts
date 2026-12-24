import {
  type CheckAddressText,
  mapCheckToAddressText,
} from "../../language-layer/check-address-text.ts";
import type { CountNote, Debt, PlacedRecord, RecordPlace } from "../hone-records/hone-record.ts";
import { mapPlacedRecordsToDebts, type PlacedDebt } from "../hone-records/placed-debt.ts";
import {
  type Measurement,
  type MeasurementIndex,
  mapPlaceToMeasurement,
} from "../measurement/measured-at.ts";
import { type FindingCounts, mapPlacesToFindingCount } from "./finding-counts.ts";
import { listReachedPlaces, type RecipeChecks } from "./record-reach.ts";

export type CheckCount = {
  readonly check: CheckAddressText;
  readonly answered: number;
};

export type DebtCount = {
  readonly place: RecordPlace;
  readonly debt: Debt;
  readonly answered: number;
  readonly checks: readonly CheckCount[];
};

export type MiscountedDebt = Omit<DebtCount, "checks"> & {
  readonly reason: "miscounted";
  readonly recorded: number;
};

type CountedChecks = RecipeChecks & {
  readonly measurements: MeasurementIndex;
  readonly counts: FindingCounts;
};

const UNCHECKED: ReadonlySet<Measurement> = new Set(["not-run", "inapplicable", "generated"]);

const createDebtCount = (
  request: CountedChecks & { readonly credited: PlacedDebt },
): readonly DebtCount[] => {
  const { credited, measurements } = request;
  const reached = listReachedPlaces({ checks: request.checks, record: credited.debt })
    .map((place) => ({
      place,
      measurement: mapPlaceToMeasurement({ measurements, reached: place }),
    }))
    .filter(({ measurement }) => !UNCHECKED.has(measurement));
  if (reached.length === 0) return [];
  const places = reached.map(({ place: { check, file } }) => ({
    check: mapCheckToAddressText({ check }),
    file,
  }));
  const answered = mapPlacesToFindingCount({ counts: request.counts, places });
  const measured = reached.every(({ measurement }) => measurement === "measured");
  if (!measured && answered <= (credited.debt.findings ?? answered)) return [];
  const checks = [...Map.groupBy(places, ({ check }) => check)].map(
    ([check, reachedByCheck]): CheckCount => ({
      check,
      answered: mapPlacesToFindingCount({ counts: request.counts, places: reachedByCheck }),
    }),
  );
  return [{ ...credited, answered, checks }];
};

export const createDebtCounts = (
  request: CountedChecks & { readonly credited: readonly PlacedRecord[] },
): readonly DebtCount[] =>
  mapPlacedRecordsToDebts(request.credited).flatMap((credited) =>
    createDebtCount({ ...request, credited }),
  );

export const mapDebtCountsToMiscounted = (request: {
  readonly counts: readonly DebtCount[];
}): readonly MiscountedDebt[] =>
  request.counts.flatMap((count) => {
    const recorded = count.debt.findings;
    const { place, debt, answered } = count;
    return recorded !== undefined && answered !== recorded
      ? [{ place, debt, answered, reason: "miscounted", recorded }]
      : [];
  });

export const mapDebtCountsToNotes = (request: {
  readonly counts: readonly DebtCount[];
}): readonly CountNote[] =>
  request.counts.flatMap(({ place, debt }) =>
    debt.findings === undefined ? [{ place, note: { kind: "count-missing", debt } }] : [],
  );
