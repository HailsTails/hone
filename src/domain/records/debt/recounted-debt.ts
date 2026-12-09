import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import type { RunReport } from "../../report/run-report.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { CheckMeasurement } from "../../runner/check-observations.ts";
import { mapDebtToCountedPlace } from "../answering/check-totals.ts";
import type { DebtCount } from "../answering/debt-counts.ts";
import { mapPairToKey } from "../answering/finding-counts.ts";
import {
  createWrittenCount,
  type Debt,
  mapDebtToInlineExceptionCounting,
  type RecordPlace,
  type WrittenCount,
} from "../hone-records/hone-record.ts";

export type CheckFindings = WrittenCount & { readonly check: CheckAddressText };

export type RecountedDebt =
  | (WrittenCount & { readonly place: RecordPlace; readonly debt: Debt })
  | (WrittenCount & {
      readonly place: RecordPlace;
      readonly debt: Debt;
      readonly raisedFrom: number;
    })
  | {
      readonly place: RecordPlace;
      readonly debt: Debt;
      readonly checks: readonly CheckFindings[];
    };

const mapDebtToTouch = (request: {
  readonly touched: TouchedSet;
  readonly debt: Debt;
}): "touched" | "untouched" | "unmeasured" => {
  const { touched } = request;
  if (!("paths" in touched)) {
    return "unmeasured";
  }
  return touched.paths.has(request.debt.file) ? "touched" : "untouched";
};

const mapCountToFill = (request: {
  readonly count: DebtCount;
  readonly touched: TouchedSet;
}): readonly RecountedDebt[] => {
  const { place, debt, answered, inlineExceptions } = request.count;
  return debt.findings === undefined &&
    mapDebtToTouch({ touched: request.touched, debt }) === "untouched"
    ? [{ place, debt, ...createWrittenCount({ findings: answered, inlineExceptions }) }]
    : [];
};

type CountRaise =
  | { readonly raise: "raised"; readonly recorded: number }
  | { readonly raise: "baselined" }
  | { readonly raise: "left"; readonly recorded: number; readonly because: UnraisedBecause }
  | { readonly raise: "not-owed" };

export type UnraisedBecause = "touched" | "beyond-inline-exceptions" | "inline-exceptions-counted";

export type UnraisedDebt = Omit<DebtCount, "checks"> & {
  readonly recorded: number;
  readonly because: UnraisedBecause;
};

type CountRequest = {
  readonly count: DebtCount;
  readonly touched: TouchedSet;
  readonly baselined: ReadonlySet<string>;
};

const createCountRaise = (request: CountRequest): CountRaise => {
  const { debt, answered, inlineExceptions } = request.count;
  const recorded = debt.findings;
  if (recorded === undefined || answered <= recorded) return { raise: "not-owed" };
  if (mapDebtToCountedPlace(debt).some((pair) => request.baselined.has(mapPairToKey(pair)))) {
    return { raise: "baselined" };
  }
  if (inlineExceptions === 0) return { raise: "not-owed" };
  if (mapDebtToInlineExceptionCounting(debt) === "inline-exceptions-counted") {
    return { raise: "left", recorded, because: "inline-exceptions-counted" };
  }
  if (answered - recorded !== inlineExceptions) {
    return { raise: "left", recorded, because: "beyond-inline-exceptions" };
  }
  switch (mapDebtToTouch({ touched: request.touched, debt })) {
    case "untouched":
      return { raise: "raised", recorded };
    case "touched":
      return { raise: "left", recorded, because: "touched" };
    case "unmeasured":
      return { raise: "not-owed" };
  }
};

const mapCountToRaised = (request: CountRequest): readonly RecountedDebt[] => {
  const { place, debt, answered, inlineExceptions } = request.count;
  const raise = createCountRaise(request);
  const written = createWrittenCount({ findings: answered, inlineExceptions });
  switch (raise.raise) {
    case "raised":
      return [{ place, debt, ...written, raisedFrom: raise.recorded }];
    case "baselined":
      return [{ place, debt, ...written }];
    case "left":
    case "not-owed":
      return [];
  }
};

type RecountRequest = {
  readonly touched: TouchedSet;
  readonly baselined: readonly CheckMeasurement[];
};

const createBaselinedKeys = (request: RecountRequest): ReadonlySet<string> =>
  new Set(request.baselined.map(mapPairToKey));

export const createUnraisedDebt = (
  request: RecountRequest & { readonly report: Pick<RunReport, "debtCounts"> },
): readonly UnraisedDebt[] => {
  const baselined = createBaselinedKeys(request);
  return request.report.debtCounts.flatMap((count): readonly UnraisedDebt[] => {
    const raise = createCountRaise({ count, touched: request.touched, baselined });
    const { place, debt, answered, inlineExceptions } = count;
    return raise.raise === "left"
      ? [
          {
            place,
            debt,
            answered,
            inlineExceptions,
            recorded: raise.recorded,
            because: raise.because,
          },
        ]
      : [];
  });
};

const mapCountToCheckRecords = (request: {
  readonly count: DebtCount;
  readonly touched: TouchedSet;
}): readonly RecountedDebt[] => {
  const { place, debt } = request.count;
  const checks = request.count.checks.flatMap(
    ({ check, answered, inlineExceptions }): readonly CheckFindings[] =>
      answered > 0
        ? [{ check, ...createWrittenCount({ findings: answered, inlineExceptions }) }]
        : [],
  );
  return request.touched.measured === "pinned-ancestor" &&
    debt.reach.reaches === "whole-symptom" &&
    checks.length > 0 &&
    mapDebtToTouch({ touched: request.touched, debt }) === "untouched"
    ? [{ place, debt, checks }]
    : [];
};

const mapPlaceToKey = (place: RecordPlace): string => `${place.file}:${place.index}`;

export const createRecountedDebt = (
  request: RecountRequest & { readonly report: Pick<RunReport, "stale" | "debtCounts"> },
): readonly RecountedDebt[] => {
  const baselined = createBaselinedKeys(request);
  const checkRecords = request.report.debtCounts.flatMap((count) =>
    mapCountToCheckRecords({ count, touched: request.touched }),
  );
  const replaced = new Set(checkRecords.map(({ place }) => mapPlaceToKey(place)));
  const inlineExceptions = new Map(
    request.report.debtCounts.map((count) => [mapPlaceToKey(count.place), count.inlineExceptions]),
  );
  const recounted = [
    ...request.report.stale.flatMap((stale): readonly RecountedDebt[] =>
      stale.kind === "record" && stale.record.reason === "over-counted"
        ? [
            {
              place: stale.record.place,
              debt: stale.record.debt,
              ...createWrittenCount({
                findings: stale.record.answered,
                inlineExceptions: inlineExceptions.get(mapPlaceToKey(stale.record.place)) ?? 0,
              }),
            },
          ]
        : [],
    ),
    ...request.report.debtCounts.flatMap((count) =>
      mapCountToFill({ count, touched: request.touched }),
    ),
    ...request.report.debtCounts.flatMap((count) =>
      mapCountToRaised({ count, touched: request.touched, baselined }),
    ),
  ];
  return [...recounted.filter(({ place }) => !replaced.has(mapPlaceToKey(place))), ...checkRecords];
};
