import type { RepoPath } from "../repository/repo-path-types.ts";

export type UnprojectedFolderReport = {
  readonly folder: RepoPath;
  readonly selectionFolder: RepoPath;
};
