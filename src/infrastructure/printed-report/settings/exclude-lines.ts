import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import type { PruneCommand } from "../records/debt-lines.ts";

export const mapStaleExcludeToLine = (
  request: PruneCommand & { readonly exclude: RepoPath },
): string =>
  `${SETTINGS_FILE_NAME} exclude ${request.exclude}; it matches no tracked file, and a run reads only tracked files, so it has no effect: run ${request.pruneCommand} to remove it`;

export const mapRemovedExcludeToLine = (request: { readonly exclude: RepoPath }): string =>
  `${SETTINGS_FILE_NAME} exclude ${request.exclude} removed: stale, it matches no tracked file`;

export const mapNestedRepositoryToLine = (request: { readonly folder: RepoPath }): string =>
  `${request.folder}: holds its own ${SETTINGS_FILE_NAME}, so this run leaves it to that folder's own check`;
