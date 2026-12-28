import type { FolderScopedKey } from "../settings/scoped-folders.ts";
import type { GitFailure } from "./git-failure.ts";
import type { PushRefusal } from "./push-refusal.ts";
import type { RepoPath } from "./repo-path-types.ts";
import type { UnheldTrackedName } from "./unheld-tracked-name.ts";

export type GitFailedDetail = GitFailure | PushRefusal | UnheldTrackedName;

export type RepositoryFailure =
  | { readonly kind: "git-failed"; readonly detail: GitFailedDetail }
  | {
      readonly kind: "config-root-untracked";
      readonly root: RepoPath;
      readonly settingsFile: RepoPath;
    }
  | {
      readonly kind: "convention-folder-untracked";
      readonly key: FolderScopedKey;
      readonly folder: RepoPath;
      readonly settingsFile: RepoPath;
    };
