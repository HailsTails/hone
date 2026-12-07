import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Commit } from "../../domain/repository/commit-types.ts";
import type { GitFailure } from "../../domain/repository/git-failure.ts";
import type { MergeBaseFailure } from "../../domain/repository/merge-base-failure.ts";
import type { Result } from "../../domain/result.ts";

export type GitCommitPort = {
  readonly readCommit: (request: {
    readonly repoRoot: AbsolutePath;
    readonly revision: string;
  }) => Result<Commit, GitFailure>;
  readonly readMergeBase: (request: {
    readonly repoRoot: AbsolutePath;
    readonly commit: Commit;
  }) => Result<Commit, MergeBaseFailure>;
};
