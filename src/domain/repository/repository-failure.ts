import type { GitFailure } from "./git-failure.ts";
import type { PushRefusal } from "./push-refusal.ts";
import type { RepoPath } from "./repo-path-types.ts";

export type GitFailedDetail = GitFailure | PushRefusal;

export type RepositoryFailure =
  | { readonly kind: "git-failed"; readonly detail: GitFailedDetail }
  | {
      readonly kind: "config-root-untracked";
      readonly root: RepoPath;
      readonly settingsFile: RepoPath;
    };
