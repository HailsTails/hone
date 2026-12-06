import type { RunReport } from "../../report/run-report.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { DebtCount } from "../answering/debt-counts.ts";
import type { RecordPlace, StatedDebt } from "../hone-records/hone-record.ts";

export type RecountedDebt = {
  readonly place: RecordPlace;
  readonly debt: StatedDebt;
  readonly findings: number;
};

const mapDebtToTouch = (request: {
  readonly touched: TouchedSet;
  readonly debt: StatedDebt;
}): "touched" | "untouched" | "unmeasured" => {
  const { touched } = request;
  if (
    touched.measured === "no" ||
    touched.measured === "elsewhere" ||
    touched.measured === "later-change"
  ) {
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

export const createRecountedDebt = (request: {
  readonly report: Pick<RunReport, "stale" | "debtCounts">;
  readonly touched: TouchedSet;
}): readonly RecountedDebt[] => [
  ...request.report.stale.flatMap((stale): readonly RecountedDebt[] =>
    stale.kind === "record" && stale.record.reason === "over-counted"
      ? [{ place: stale.record.place, debt: stale.record.debt, findings: stale.record.answered }]
      : [],
  ),
  ...request.report.debtCounts.flatMap((count) =>
    mapCountToFill({ count, touched: request.touched }),
  ),
];
