import { createRunFailure } from "../../../domain/report/run-failure.ts";
import type { RecordsReader } from "../../ports/records/records-reader.ts";
import type { RecordsFolderContent } from "../../ports/records/records-source-of.ts";
import type { FoundTreeRecordsSource } from "../../ports/records/records-source.ts";
import { createRecordsAtBase, readHoneRecords } from "../../records/read-hone-records.ts";
import type { VersionTwoStages } from "../../run/version-two-run.ts";
import { FOUND_TREE_REVISION } from "./found-tree-reach.ts";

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
      readAtBase: () =>
        createRecordsAtBase({ read: source.readAt(), revision: FOUND_TREE_REVISION }),
      recordsReader: request.recordsReader,
      content,
    });
    return read.outcome === "failed"
      ? { outcome: "failed", error: createRunFailure({ source: read.error }) }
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
