import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Commit } from "../../domain/repository/commit-types.ts";
import type { EntryNotInGit } from "../../domain/repository/entry-not-in-git.ts";
import type { GitFailure } from "../../domain/repository/git-failure.ts";
import type {
  AddedLine,
  HistoryCommit,
  HistoryDepth,
  HistoryPathChange,
} from "../../domain/repository/history-commit.ts";
import type { PushRefusal } from "../../domain/repository/push-refusal.ts";
import type { RenamedPaths } from "../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";

export type BaseFileText =
  | { readonly presence: "absent-from-base" }
  | { readonly presence: "present-in-base"; readonly text: string };

export type GitContentQuery = {
  readonly repoRoot: AbsolutePath;
  readonly commit: Commit;
  readonly file: RepoPath;
};

export type GitChangeQuery = {
  readonly repoRoot: AbsolutePath;
  readonly since: Commit;
};

export type GitPort = {
  readonly trackedPaths: (request: {
    readonly repoRoot: AbsolutePath;
  }) => Result<readonly RepoPath[], GitFailure>;
  readonly entriesNotInGit: (request: {
    readonly repoRoot: AbsolutePath;
  }) => Result<readonly EntryNotInGit[], GitFailure>;
  readonly changedSince: (request: GitChangeQuery) => Result<readonly RepoPath[], GitFailure>;
  readonly textInBase: (request: GitContentQuery) => Result<BaseFileText, GitFailure>;
  readonly renamedSince: (request: GitChangeQuery) => Result<RenamedPaths, GitFailure>;
};

export type GitHistoryPort = {
  readonly mergedTags: (request: {
    readonly repoRoot: AbsolutePath;
    readonly pattern: string;
  }) => Result<readonly string[], GitFailure>;
  readonly commitsAfter: (request: {
    readonly repoRoot: AbsolutePath;
    readonly revision: string;
  }) => Result<readonly CommitRecord[], GitFailure>;
};

export type GitPathChangeQuery = {
  readonly repoRoot: AbsolutePath;
  readonly commit: Commit;
  readonly change: HistoryPathChange;
};

export type GitChangeHistoryPort = {
  readonly readDepth: (request: {
    readonly repoRoot: AbsolutePath;
  }) => Result<HistoryDepth, GitFailure>;
  readonly readCommits: (request: {
    readonly repoRoot: AbsolutePath;
  }) => Result<readonly HistoryCommit[], GitFailure>;
  readonly readAddedLines: (
    request: GitPathChangeQuery,
  ) => Result<readonly AddedLine[], GitFailure>;
};

export type GitTreePort = {
  readonly pathsAt: (request: {
    readonly repoRoot: AbsolutePath;
    readonly commit: Commit;
  }) => Result<readonly RepoPath[], GitFailure>;
};

export type PrePushScope =
  | { readonly kind: "check" }
  | { readonly kind: "deletions-only" }
  | { readonly kind: "no-updates" };

export type GitPrePushQuery = {
  readonly repoRoot: AbsolutePath;
  readonly remote: string;
  readonly updates: string;
};

export type GitPrePushResult = Result<PrePushScope, GitFailure | PushRefusal>;

export type GitPrePushPort = {
  readonly resolveScope: (request: GitPrePushQuery) => GitPrePushResult;
};

export type CommitRecord = { readonly parentCount: number; readonly message: string };
