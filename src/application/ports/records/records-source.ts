import type {
  RecordsAtRevision,
  RecordsDocument,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { RecordsFolderFailure } from "../../../domain/records/records-folder-failure.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import type { Result } from "../../../domain/result.ts";

export type RecordsSource = {
  readonly read: () => Result<readonly RecordsDocument[], RecordsFolderFailure>;
  readonly readAt: (request: {
    readonly commit: Commit;
  }) => Result<RecordsAtRevision, RecordsFolderFailure>;
};

export type FoundTreeRecordsSource = Pick<RecordsSource, "read"> & {
  readonly readAt: () => Result<RecordsAtRevision, RecordsFolderFailure>;
};
