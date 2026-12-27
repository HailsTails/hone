import type { UnmatchedFixture } from "./fixture-files.ts";
import type { RepoPath } from "./repo-path-types.ts";

export type CheckedTree = {
  readonly tracked: readonly RepoPath[];
  readonly unchecked: readonly RepoPath[];
  readonly declaredConfigRoots: readonly RepoPath[];
};

export type CheckedTreeReading = {
  readonly tree: CheckedTree;
  readonly unmatchedExcludes: readonly RepoPath[];
  readonly unmatchedFixtures: readonly UnmatchedFixture[];
  readonly nestedRepositories: readonly RepoPath[];
  readonly fixtureFiles: readonly RepoPath[];
  readonly vendoredFiles: readonly RepoPath[];
};

export const TYPESCRIPT_EXTENSIONS: readonly string[] = ["ts", "tsx", "mts", "cts"];

export const TYPESCRIPT_FILE = new RegExp(`\\.(?:${TYPESCRIPT_EXTENSIONS.join("|")})$`, "u");

export const typescriptFilesOf = (request: {
  readonly tracked: readonly RepoPath[];
}): readonly RepoPath[] =>
  request.tracked.filter((trackedPath) => TYPESCRIPT_FILE.test(trackedPath));
