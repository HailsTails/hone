import type { RepoPath } from "../repository/repo-path-types.ts";
import { isRepoPath } from "../repository/repo-path.ts";
import { SETTINGS_FILE_NAME } from "./settings-file.ts";

const NESTED_SETTINGS_FILE = `/${SETTINGS_FILE_NAME}`;

export const createNestedRepositories = (request: {
  readonly tracked: readonly RepoPath[];
}): readonly RepoPath[] => {
  const folders = request.tracked
    .filter((path) => path.endsWith(NESTED_SETTINGS_FILE))
    .map((path) => path.slice(0, -NESTED_SETTINGS_FILE.length))
    .filter(isRepoPath);
  return folders.filter((folder) => folders.every((outer) => !folder.startsWith(`${outer}/`)));
};
