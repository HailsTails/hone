import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { escapedGlobPath } from "../../../protocol/check-scope/escaped-glob-path.ts";
import { createScopeFileName } from "./scopes.ts";

const listFolders = (file: string): readonly string[] => {
  const segments = file.split("/").slice(0, -1);
  return segments.map((_, depth) => segments.slice(0, depth + 1).join("/"));
};

export const createUnjudgedPatterns = (request: {
  readonly directory: RepoPath | undefined;
  readonly judged: readonly RepoPath[];
  readonly unjudged: readonly RepoPath[];
}): readonly string[] => {
  const { directory } = request;
  const mapFileToScopeName = (file: RepoPath): string => createScopeFileName({ directory, file });
  const judgedFolders = new Set(request.judged.map(mapFileToScopeName).flatMap(listFolders));
  const patterns = request.unjudged.map(mapFileToScopeName).map((name) => {
    const folder = listFolders(name).find((candidate) => !judgedFolders.has(candidate));
    return folder === undefined
      ? `./${escapedGlobPath({ path: name })}`
      : `./${escapedGlobPath({ path: folder })}/**`;
  });
  return [...new Set(patterns)].toSorted();
};
