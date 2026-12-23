import type { RepoPath } from "./repo-path-types.ts";

export type CheckedTree = {
  readonly tracked: readonly RepoPath[];
  readonly unchecked: readonly RepoPath[];
  readonly declaredConfigRoots: readonly RepoPath[];
};

export type CheckedTreeReading = {
  readonly tree: CheckedTree;
  readonly unmatchedExcludes: readonly RepoPath[];
  readonly unmatchedFixtures: readonly string[];
  readonly nestedRepositories: readonly RepoPath[];
  readonly fixtureFiles: readonly RepoPath[];
};
