import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";

export const SINGLE_FILE = repoPathOf("discipline-exceptions.json");

export const SPLIT_FOLDER = repoPathOf("discipline-exceptions");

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
}): "records-file" | "other-file" =>
  request.path === SINGLE_FILE ||
  (request.path.startsWith(`${SPLIT_FOLDER}/`) && request.path.endsWith(RECORDS_FILE_EXTENSION))
    ? "records-file"
    : "other-file";
