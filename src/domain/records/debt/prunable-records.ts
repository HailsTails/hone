import type { RunReport } from "../../report/run-report.ts";
import type { UnansweringRecord } from "../answering/answering.ts";

export const mapReportToPrunableRecords = (request: {
  readonly report: Pick<RunReport, "stale">;
}): readonly UnansweringRecord[] =>
  request.report.stale.flatMap((stale) =>
    stale.kind === "record" &&
    stale.record.reason !== "over-counted" &&
    stale.record.placed.record.kind !== "debt"
      ? [stale.record]
      : [],
  );
