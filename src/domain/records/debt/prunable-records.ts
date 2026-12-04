import type { RunReport } from "../../report/run-report.ts";
import type { StaleRecord } from "../answering/answering.ts";

export const mapReportToPrunableRecords = (request: {
  readonly report: Pick<RunReport, "stale">;
}): readonly StaleRecord[] =>
  request.report.stale.flatMap((stale) =>
    stale.kind === "record" && stale.record.placed.record.kind !== "debt" ? [stale.record] : [],
  );
