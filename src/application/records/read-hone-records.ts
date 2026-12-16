import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { HoneRecordsFailure } from "../../domain/records/hone-records-failure.ts";
import type {
  RecordsAtBase,
  RecordsAtRevision,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import type { RecordRepointing } from "../../domain/records/hone-records/records-edit.ts";
import {
  movedPathRefusalsOf,
  recordsFollowingRenames,
} from "../../domain/records/hone-records/records-following-renames.ts";
import type { RecordsFolderFailure } from "../../domain/records/records-folder-failure.ts";
import type { Commit } from "../../domain/repository/commit-types.ts";
import { createGitFailedAvailability } from "../../domain/repository/git-failed-availability.ts";
import type { RenamedSinceBase } from "../../domain/repository/renamed-path.ts";
import type { Result } from "../../domain/result.ts";
import type { RecordsContent, RecordsReader } from "../ports/records/records-reader.ts";
import type { RecordsSource } from "../ports/records/records-source.ts";

export const createRecordsAtBase = (request: {
  readonly read: Result<RecordsAtRevision, RecordsFolderFailure>;
  readonly revision: string;
}): Result<RecordsAtBase, HoneRecordsFailure> => {
  const { read } = request;
  if (read.outcome === "ok") {
    return { outcome: "ok", value: { measured: "yes", ...read.value } };
  }
  return read.error.kind === "git-failed"
    ? {
        outcome: "ok",
        value: {
          measured: "no",
          base: createGitFailedAvailability({ revision: request.revision, failure: read.error }),
        },
      }
    : { outcome: "failed", error: { kind: "records-folder", failure: read.error } };
};

export const readRecordsAtBase = (request: {
  readonly source: Pick<RecordsSource, "readAt">;
  readonly recordsAt: Commit;
}): Result<RecordsAtBase, HoneRecordsFailure> =>
  createRecordsAtBase({
    read: request.source.readAt({ commit: request.recordsAt }),
    revision: request.recordsAt,
  });

export const readHoneRecords = (request: {
  readonly source: Pick<RecordsSource, "read">;
  readonly readAtBase: () => Result<RecordsAtBase, HoneRecordsFailure>;
  readonly recordsReader: Pick<RecordsReader, "recordsReadingOf">;
  readonly catalogue: SymptomCatalogue;
  readonly content: RecordsContent;
}): Result<RecordsReading, HoneRecordsFailure> => {
  const working = request.source.read();
  if (working.outcome === "failed") {
    return { outcome: "failed", error: { kind: "records-folder", failure: working.error } };
  }
  const base = request.readAtBase();
  if (base.outcome === "failed") {
    return base;
  }
  const reading = request.recordsReader.recordsReadingOf({
    documents: working.value,
    catalogue: request.catalogue,
    content: request.content,
    base: base.value,
  });
  return reading.outcome === "failed"
    ? { outcome: "failed", error: { kind: "records-documents", refusals: reading.error } }
    : reading;
};

export const readingFollowingRenames = (request: {
  readonly reading: RecordsReading;
  readonly renamed: RenamedSinceBase;
  readonly moved: readonly RecordRepointing[];
}): RecordsReading => {
  const { reading, renamed } = request;
  if (renamed.measured === "no") {
    return reading.base.measured === "no"
      ? reading
      : { ...reading, base: { measured: "no", base: renamed.base } };
  }
  return {
    ...reading,
    records: recordsFollowingRenames({ records: reading.records, moved: request.moved }),
    refused: [...reading.refused, ...movedPathRefusalsOf({ moved: request.moved })],
  };
};
