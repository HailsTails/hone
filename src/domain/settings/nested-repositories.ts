import { createOutermostFolders } from "../repository/outermost-folders.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import { isRepoPath } from "../repository/repo-path.ts";
import type { SettingsFileName } from "./settings-file.ts";

export const createNestedRepositories = (request: {
  readonly tracked: readonly RepoPath[];
  readonly settingsFile: SettingsFileName;
}): readonly RepoPath[] => {
  const nestedSettingsFile = `/${request.settingsFile}`;
  return createOutermostFolders({
    folders: request.tracked
      .filter((path) => path.endsWith(nestedSettingsFile))
      .map((path) => path.slice(0, -nestedSettingsFile.length))
      .filter(isRepoPath),
  });
};
