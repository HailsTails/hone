import type { RepoPath } from "../../domain/repository/repo-path-types.ts";

export const RECORDS_FILE_EXTENSION = ".json";

const mapTextsToOrder = (request: { readonly left: string; readonly right: string }): number => {
  if (request.left === request.right) {
    return 0;
  }
  return request.left < request.right ? -1 : 1;
};

export const sortInTextOrder = (request: {
  readonly paths: readonly RepoPath[];
}): readonly RepoPath[] =>
  request.paths.toSorted((left, right) => mapTextsToOrder({ left, right }));

export const mapPathToRecordsFileStanding = (request: {
  readonly path: RepoPath;
  readonly exceptionsFile: RepoPath;
  readonly exceptionsFolder: RepoPath;
}): "records-file" | "other-file" =>
  request.path === request.exceptionsFile ||
  (request.path.startsWith(`${request.exceptionsFolder}/`) &&
    request.path.endsWith(RECORDS_FILE_EXTENSION))
    ? "records-file"
    : "other-file";
