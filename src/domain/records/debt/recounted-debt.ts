import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import type { RunReport } from "../../report/run-report.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { DebtCount } from "../answering/debt-counts.ts";
import type { RecordPlace, StatedDebt } from "../hone-records/hone-record.ts";

export type CheckFindings = { readonly check: CheckAddressText; readonly findings: number };

export type RecountedDebt =
  | { readonly place: RecordPlace; readonly debt: StatedDebt; readonly findings: number }
  | {
      readonly place: RecordPlace;
      readonly debt: StatedDebt;
      readonly checks: readonly CheckFindings[];
    };

const mapDebtToTouch = (request: {
  readonly touched: TouchedSet;
  readonly debt: StatedDebt;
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
  const { place, debt, answered } = request.count;
  return debt.findings === undefined &&
    mapDebtToTouch({ touched: request.touched, debt }) === "untouched"
    ? [{ place, debt, findings: answered }]
    : [];
};

const mapCountToCheckRecords = (request: {
  readonly count: DebtCount;
  readonly touched: TouchedSet;
}): readonly RecountedDebt[] => {
  const { place, debt } = request.count;
  const checks = request.count.checks.flatMap(({ check, answered }): readonly CheckFindings[] =>
    answered > 0 ? [{ check, findings: answered }] : [],
  );
  return request.touched.measured === "pinned-ancestor" &&
    debt.reach.reaches === "whole-symptom" &&
    checks.length > 0 &&
    mapDebtToTouch({ touched: request.touched, debt }) === "untouched"
    ? [{ place, debt, checks }]
    : [];
};

const mapPlaceToKey = (place: RecordPlace): string => `${place.file}:${place.index}`;

export const createRecountedDebt = (request: {
  readonly report: Pick<RunReport, "stale" | "debtCounts">;
  readonly touched: TouchedSet;
}): readonly RecountedDebt[] => {
  const checkRecords = request.report.debtCounts.flatMap((count) =>
    mapCountToCheckRecords({ count, touched: request.touched }),
  );
  const replaced = new Set(checkRecords.map(({ place }) => mapPlaceToKey(place)));
  const recounted = [
    ...request.report.stale.flatMap((stale): readonly RecountedDebt[] =>
      stale.kind === "record" && stale.record.reason === "over-counted"
        ? [{ place: stale.record.place, debt: stale.record.debt, findings: stale.record.answered }]
        : [],
    ),
    ...request.report.debtCounts.flatMap((count) =>
      mapCountToFill({ count, touched: request.touched }),
    ),
  ];
  return [...recounted.filter(({ place }) => !replaced.has(mapPlaceToKey(place))), ...checkRecords];
};
