import type { RepoPath } from "./repo-path-types.ts";

export type FixturePlace = "fixture" | "checked";

export const mapPathToFixturePlace = (request: {
  readonly path: RepoPath;
  readonly fixtures: readonly string[];
}): FixturePlace =>
  request.path
    .split("/")
    .slice(0, -1)
    .some((folder) => request.fixtures.includes(folder))
    ? "fixture"
    : "checked";
