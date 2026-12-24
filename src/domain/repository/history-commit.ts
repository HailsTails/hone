import type { Commit } from "./commit-types.ts";
import type { RepoPath } from "./repo-path-types.ts";

export type HistoryPathChange =
  | { readonly kind: "changed"; readonly path: RepoPath }
  | { readonly kind: "renamed"; readonly from: RepoPath; readonly to: RepoPath };

export type HistoryCommit = {
  readonly commit: Commit;
  readonly changes: readonly HistoryPathChange[];
};

export type AddedLine = { readonly line: number; readonly text: string };

export type HistoryDepth = "complete" | "shallow";
