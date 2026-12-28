import type { RepoPath } from "../repository/repo-path-types.ts";
import { mapFileToDeepestFolder } from "../repository/repository-folder.ts";

export type TestFileNames = {
  readonly suffixes: readonly [string, ...string[]];
  readonly folders: readonly string[];
  readonly integrationSuffixes: readonly string[];
};

export type FolderTestFileNames = TestFileNames & { readonly within: RepoPath };

export type TestFiles = TestFileNames & { readonly inFolders?: readonly FolderTestFileNames[] };

export const DEFAULT_TEST_FILES: TestFiles = {
  suffixes: ["test", "spec"],
  folders: [],
  integrationSuffixes: ["integration"],
};

export const findTestFileNames = (request: {
  readonly file: RepoPath;
  readonly testFiles: TestFiles;
}): TestFileNames => {
  const { inFolders = [] } = request.testFiles;
  const deepest = mapFileToDeepestFolder({
    folders: inFolders.map(({ within }) => within),
    file: request.file,
  });
  return inFolders.find(({ within }) => within === deepest) ?? request.testFiles;
};
