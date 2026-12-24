import type { RepoPath } from "./repo-path-types.ts";

export type Exclusion = "excluded" | "checked";

export const mapNameToExclusion = (request: {
  readonly name: string;
  readonly excluded: readonly RepoPath[];
}): Exclusion =>
  request.excluded.some(
    (excludedPath) => request.name === excludedPath || request.name.startsWith(`${excludedPath}/`),
  )
    ? "excluded"
    : "checked";

export const exclusionOf = (request: {
  readonly path: RepoPath;
  readonly excluded: readonly RepoPath[];
}): Exclusion => mapNameToExclusion({ name: request.path, excluded: request.excluded });

export const createUnmatchedExcludes = (request: {
  readonly excluded: readonly RepoPath[];
  readonly trackedNames: readonly string[];
}): readonly RepoPath[] =>
  [...new Set(request.excluded)].filter((entry) =>
    request.trackedNames.every(
      (name) => mapNameToExclusion({ name, excluded: [entry] }) === "checked",
    ),
  );
