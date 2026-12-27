import type { RecordsAtRevision } from "../../../domain/records/hone-records/hone-record.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { FoundTreeFailure } from "../../../domain/repository/upgrade/found-tree-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { RecordsFolderRequest, RecordsSourceOf } from "../records/records-source-of.ts";
import type { RecordsSource } from "../records/records-source.ts";
import type { FoundTreeExceptions } from "./exception-repository.ts";
import type { FoundTreeTextPort } from "./found-tree-text.ts";

export type FoundTreeRecordsSource = Pick<RecordsSource, "read"> & {
  readonly readAt: () => Result<RecordsAtRevision, FoundTreeFailure>;
};

export type CreateFoundTreeRecordsSource = (
  request: RecordsFolderRequest,
) => FoundTreeRecordsSource;

export type FoundTreeRecordsSourceOf = (request: {
  readonly recordsSourceOf: RecordsSourceOf;
  readonly exceptionsOf: (request: { readonly repoRoot: AbsolutePath }) => FoundTreeExceptions;
  readonly foundTree: FoundTreeTextPort;
}) => CreateFoundTreeRecordsSource;
