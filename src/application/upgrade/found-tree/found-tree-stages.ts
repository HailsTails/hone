import type {
  RecordsAtBase,
  RecordsAtRevision,
} from "../../../domain/records/hone-records/hone-record.ts";
import { createRunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { FoundTreeFailure } from "../../../domain/repository/found-tree-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { RecordsReader } from "../../ports/records/records-reader.ts";
import type { RecordsFolderContent } from "../../ports/records/records-source-of.ts";
import type { FoundTreeRecordsSource } from "../../ports/records/records-source.ts";
import { readHoneRecords } from "../../records/read-hone-records.ts";
import type { VersionTwoStages } from "../../run/version-two-run.ts";

const mapFoundTreeReadToRecordsAtBase = (request: {
  readonly read: Result<RecordsAtRevision, FoundTreeFailure>;
}): RecordsAtBase =>
  request.read.outcome === "ok"
    ? { measured: "yes", ...request.read.value }
    : { measured: "no", base: { state: "found-tree-unreadable", failure: request.read.error } };

export const createFoundTreeStages = (request: {
  readonly sourceFor: (request: {
    readonly content: RecordsFolderContent;
  }) => FoundTreeRecordsSource;
  readonly recordsReader: Pick<RecordsReader, "recordsReadingOf">;
}): Pick<VersionTwoStages, "records" | "renamed" | "touched"> => ({
  records: ({ content }) => {
    const source = request.sourceFor({ content });
    const read = readHoneRecords({
      source,
      readAtBase: () => ({
        outcome: "ok",
        value: mapFoundTreeReadToRecordsAtBase({ read: source.readAt() }),
      }),
      recordsReader: request.recordsReader,
      content,
    });
    return read.outcome === "failed"
      ? { outcome: "failed", error: createRunLoadFailure({ source: read.error }) }
      : read;
  },
  renamed: () => ({ measured: "yes", renamed: new Map() }),
  touched: ({ scope }) => {
    switch (scope.forfeiture) {
      case "elsewhere":
        return { measured: "elsewhere" };
      case "this-run":
        return { measured: "yes", paths: new Set() };
      case "no-new-findings":
        return { measured: "no", base: { state: "not-given" } };
    }
  },
});
