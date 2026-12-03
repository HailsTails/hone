import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";

const CONFIG_ROOT_REPAIR = `an eslintConfigRoots entry is a folder git tracks files under outside every excluded path, spelled exactly as git spells it; fix or remove it in ${SETTINGS_FILE_NAME}`;

export const mapConfigRootUntrackedToFields = (request: {
  readonly root: RepoPath;
}): readonly string[] => [`${request.root}:`, CONFIG_ROOT_REPAIR];
