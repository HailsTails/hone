import type {
  RecordsDocumentRefusal,
  RecordsReading,
} from "../../../domain/records/hone-records/hone-record.ts";
import type {
  RecordsDocument,
  RecordsEdit,
} from "../../../domain/records/hone-records/records-edit.ts";
import type { RecordsFolderFailure } from "../../../domain/records/records-folder-failure.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { RecordsContent } from "./records-reader.ts";
import type { RecordsAtBase, RecordsAtRevision, WrittenRecordsEdit } from "./written-records.ts";

export type RecordsEditFailure = {
  readonly kind: "records-documents";
  readonly refusals: readonly RecordsDocumentRefusal[];
};

export type HeldRecords = {
  readonly documents: readonly RecordsDocument[];
  readonly mapDocumentsToReading: (request: {
    readonly documents: readonly RecordsDocument[];
    readonly content: RecordsContent;
    readonly base: RecordsAtBase;
  }) => Result<RecordsReading, readonly RecordsDocumentRefusal[]>;
  readonly mapEditToWritten: (request: {
    readonly edit: RecordsEdit;
  }) => Result<WrittenRecordsEdit, RecordsEditFailure>;
};

export type RecordsSource = {
  readonly read: () => Result<HeldRecords, RecordsFolderFailure>;
  readonly readAt: (request: {
    readonly commit: Commit;
  }) => Result<RecordsAtRevision, RecordsFolderFailure | GitFailure>;
};
