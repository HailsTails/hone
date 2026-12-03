import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";

export type ExcludeEntriesEditor = {
  readonly remove: (request: {
    readonly text: string;
    readonly entries: readonly RepoPath[];
  }) => string;
};
