import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";

export const mapConfigRootUntrackedToFields = (request: {
  readonly root: RepoPath;
  readonly settingsFile: RepoPath;
}): readonly string[] => [
  `${request.root}:`,
  `an eslintConfigRoots entry is a folder git tracks files under outside every excluded path, spelled exactly as git spells it; fix or remove it in ${request.settingsFile}`,
];
