import type { RenamedPaths } from "./renamed-path.ts";
import type { RepoPath } from "./repo-path-types.ts";
import type { TouchedSet } from "./touched-set.ts";

export const createChangedPaths = (request: {
  readonly touched: TouchedSet;
  readonly renamed: RenamedPaths;
}): ReadonlySet<RepoPath> => {
  const { touched, renamed } = request;
  if (!("paths" in touched)) {
    return new Set();
  }
  return new Set([
    ...touched.paths,
    ...[...renamed].flatMap(([headPath, { basePath }]) => [headPath, basePath]),
  ]);
};
