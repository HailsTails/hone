import type {
  RecordsAtRevision,
  RecordsDocument,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { RecordsFolderFailure } from "../../../domain/records/records-folder-failure.ts";
import type { Result } from "../../../domain/result.ts";

export type RecordsSource = {
  readonly read: () => Result<readonly RecordsDocument[], RecordsFolderFailure>;
  readonly readAt: (request: {
    readonly revision: string;
  }) => Result<RecordsAtRevision, RecordsFolderFailure>;
};
