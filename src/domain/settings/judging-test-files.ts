import type { RepoPath } from "../repository/repo-path-types.ts";
import type { CheckBinding } from "../runner/check-binding.ts";
import { type FolderTestFileNames, findFolderTestFileNames, type TestFiles } from "./test-files.ts";

export type JudgingTestFiles = {
  readonly reach: "test-files";
  readonly names: FolderTestFileNames;
};

export const mapCheckToTestFilesReading = (
  binding: Pick<CheckBinding, "conventions" | "scope">,
): "read" | "unread" =>
  binding.scope !== undefined || binding.conventions?.includes("testFiles") === true
    ? "read"
    : "unread";

export const findJudgingTestFiles = (request: {
  readonly file: RepoPath;
  readonly testFiles: TestFiles;
}): JudgingTestFiles | undefined => {
  const names = findFolderTestFileNames(request);
  return names === undefined ? undefined : { reach: "test-files", names };
};
