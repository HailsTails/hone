import type { RepoPath } from "../repository/repo-path-types.ts";
import { isRepoPath } from "../repository/repo-path.ts";
import type { SettingsFileName } from "./settings-file.ts";

export const createNestedRepositories = (request: {
  readonly tracked: readonly RepoPath[];
  readonly settingsFile: SettingsFileName;
}): readonly RepoPath[] => {
  const nestedSettingsFile = `/${request.settingsFile}`;
  const folders = request.tracked
    .filter((path) => path.endsWith(nestedSettingsFile))
    .map((path) => path.slice(0, -nestedSettingsFile.length))
    .filter(isRepoPath);
  return folders.filter((folder) => folders.every((outer) => !folder.startsWith(`${outer}/`)));
};
