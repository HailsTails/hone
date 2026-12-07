import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { SETTINGS_FILE_NAME } from "../../domain/settings/settings-file.ts";

export const mapNestedRepositoryToLine = (request: { readonly folder: RepoPath }): string =>
  `${request.folder}: holds its own ${SETTINGS_FILE_NAME}, so this run leaves it to that folder's own check`;
