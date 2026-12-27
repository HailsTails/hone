import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { FolderScopedKey } from "../../../domain/settings/scoped-folders.ts";

export const mapConventionFolderUntrackedToFields = (request: {
  readonly key: FolderScopedKey;
  readonly folder: RepoPath;
  readonly settingsFile: RepoPath;
}): readonly string[] => [
  `${request.folder}:`,
  `a folder in ${request.key} is one git tracks files under, spelled exactly as git spells it; fix or remove it in ${request.settingsFile}`,
];
