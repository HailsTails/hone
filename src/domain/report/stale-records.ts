import type { StaleRecord } from "../records/answering/answering.ts";
import type { StaleEntry } from "./run-report.ts";

export const mapStaleEntriesToRecords = (request: {
  readonly stale: readonly StaleEntry[];
}): readonly StaleRecord[] =>
  request.stale.flatMap((entry) => (entry.kind === "record" ? [entry.record] : []));
