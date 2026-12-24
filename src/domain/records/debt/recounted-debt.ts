import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import type { RunReport } from "../../report/run-report.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { DebtCount } from "../answering/debt-counts.ts";
import type { RecordPlace, WrittenCount } from "../hone-records/hone-record.ts";
import type { PlacedDebt } from "../hone-records/placed-debt.ts";

export type CheckFindings = WrittenCount & { readonly check: CheckAddressText };

export type RecountedDebt =
  | (PlacedDebt & WrittenCount)
  | (PlacedDebt & { readonly checks: readonly CheckFindings[] });

const mapCountToRecounted = (request: { readonly count: DebtCount }): readonly RecountedDebt[] => {
  const { place, debt, answered } = request.count;
  return debt.findings === answered ? [] : [{ place, debt, findings: answered }];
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
    !request.touched.paths.has(debt.file)
    ? [{ place, debt, checks }]
    : [];
};

const mapPlaceToKey = (place: RecordPlace): string => `${place.file}:${place.index}`;

export const createRecountedDebt = (request: {
  readonly touched: TouchedSet;
  readonly report: Pick<RunReport, "debtCounts">;
}): readonly RecountedDebt[] => {
  const { debtCounts } = request.report;
  const checkRecords = debtCounts.flatMap((count) =>
    mapCountToCheckRecords({ count, touched: request.touched }),
  );
  const replaced = new Set(checkRecords.map(({ place }) => mapPlaceToKey(place)));
  const recounted = debtCounts.flatMap((count) => mapCountToRecounted({ count }));
  return [...recounted.filter(({ place }) => !replaced.has(mapPlaceToKey(place))), ...checkRecords];
};
