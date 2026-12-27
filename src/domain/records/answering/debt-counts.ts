import {
  type CheckAddressText,
  mapCheckToAddressText,
} from "../../language-layer/check-address-text.ts";
import type { CheckMeasurement } from "../../runner/check-observations.ts";
import type { CountNote, Debt, PlacedRecord, RecordPlace } from "../hone-records/hone-record.ts";
import { mapPlacedRecordsToDebts, type PlacedDebt } from "../hone-records/placed-debt.ts";
import { listReachedPlaces, type RecipeChecks } from "../hone-records/record-reach.ts";
import {
  type Measurement,
  type MeasurementIndex,
  mapPlaceToMeasurement,
} from "../measurement/measured-at.ts";
import { type FindingCounts, mapPlacesToFindingCount } from "./finding-counts.ts";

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
  readonly measured: "every-check" | "some-checks";
  readonly recorded: number;
};

type CountedChecks = RecipeChecks & {
  readonly measurements: MeasurementIndex;
  readonly counts: FindingCounts;
};

const UNCHECKED: ReadonlySet<Measurement> = new Set(["not-run", "inapplicable", "generated"]);

type CreditedChecks = CountedChecks & { readonly credited: PlacedDebt };

type JudgedPlaces = {
  readonly places: readonly CheckMeasurement[];
  readonly measured: MiscountedDebt["measured"];
};

const createJudgedPlaces = (request: CreditedChecks): JudgedPlaces => {
  const { measurements } = request;
  const judged = listReachedPlaces({ checks: request.checks, record: request.credited.debt })
    .map((reached) => ({ reached, measurement: mapPlaceToMeasurement({ measurements, reached }) }))
    .filter(({ measurement }) => !UNCHECKED.has(measurement));
  return {
    places: judged.map(({ reached: { check, file } }) => ({
      check: mapCheckToAddressText({ check }),
      file,
    })),
    measured: judged.every(({ measurement }) => measurement === "measured")
      ? "every-check"
      : "some-checks",
  };
};

const createDebtCount = (request: CreditedChecks): readonly DebtCount[] => {
  const { credited } = request;
  const { places, measured } = createJudgedPlaces(request);
  if (places.length === 0 || measured === "some-checks") return [];
  const answered = mapPlacesToFindingCount({ counts: request.counts, places });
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

const createUndercountedDebt = (request: CreditedChecks): readonly MiscountedDebt[] => {
  const { place, debt } = request.credited;
  const { places, measured } = createJudgedPlaces(request);
  const answered = mapPlacesToFindingCount({ counts: request.counts, places });
  const recorded = debt.findings;
  return measured === "some-checks" && recorded !== undefined && answered > recorded
    ? [{ place, debt, answered, reason: "miscounted", measured, recorded }]
    : [];
};

export const createUndercountedDebts = (
  request: CountedChecks & { readonly credited: readonly PlacedRecord[] },
): readonly MiscountedDebt[] =>
  mapPlacedRecordsToDebts(request.credited).flatMap((credited) =>
    createUndercountedDebt({ ...request, credited }),
  );

export const mapDebtCountsToMiscounted = (request: {
  readonly counts: readonly DebtCount[];
}): readonly MiscountedDebt[] =>
  request.counts.flatMap((count) => {
    const recorded = count.debt.findings;
    const { place, debt, answered } = count;
    return recorded !== undefined && answered !== recorded
      ? [{ place, debt, answered, reason: "miscounted", measured: "every-check", recorded }]
      : [];
  });

export const mapDebtCountsToNotes = (request: {
  readonly counts: readonly DebtCount[];
}): readonly CountNote[] =>
  request.counts.flatMap(({ place, debt }) =>
    debt.findings === undefined ? [{ place, note: { kind: "count-missing", debt } }] : [],
  );
