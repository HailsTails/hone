import type {
  PlacedEntry,
  StructuralExceptionEntry,
} from "../../../domain/records/upgrade/discipline-exceptions/exception-entry.ts";
import type {
  ExceptionRecordsReadFailure,
  ExceptionRecordsSplitFailure,
} from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { FoundTreeFailure } from "../../../domain/repository/upgrade/found-tree-failure.ts";
import type { Result } from "../../../domain/result.ts";

export type RecordsWrite = { readonly path: RepoPath; readonly effect: "written" | "removed" };

export type RecordsSplit =
  | { readonly effect: "split"; readonly writes: readonly RecordsWrite[] }
  | { readonly effect: "already-split" | "no-records"; readonly path: RepoPath };

export type ExceptionRepository = {
  readonly read: () => Result<readonly PlacedEntry[], ExceptionRecordsReadFailure>;
  readonly moveToSplitLayout: () => Result<RecordsSplit, ExceptionRecordsSplitFailure>;
};

export type FoundTreeExceptions = {
  readonly readAt: () => Result<readonly StructuralExceptionEntry[], FoundTreeFailure>;
};

export type ExceptionRepositoryOf = (request: {
  readonly repoRoot: AbsolutePath;
}) => ExceptionRepository;

export type ExceptionBaseReader = {
  readonly readAt: (request: {
    readonly commit: Commit;
  }) => Result<readonly StructuralExceptionEntry[], GitFailure>;
};

export type CreateExceptionBaseReader = (request: {
  readonly repoRoot: AbsolutePath;
}) => ExceptionBaseReader;
