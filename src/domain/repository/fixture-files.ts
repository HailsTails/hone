import { USUAL_FIXTURE_FOLDERS } from "../settings/conventions.ts";
import type { RepoPath } from "./repo-path-types.ts";
import { isRepoPath } from "./repo-path.ts";

export type FixturePlace = "fixture" | "checked";

export type FixtureFolder = { readonly folder: RepoPath; readonly files: number };

export const mapNameToFixturePlace = (request: {
  readonly name: string;
  readonly fixtures: readonly string[];
}): FixturePlace =>
  request.name
    .split("/")
    .slice(0, -1)
    .some((folder) => request.fixtures.includes(folder))
    ? "fixture"
    : "checked";

export const mapPathToFixturePlace = (request: {
  readonly path: RepoPath;
  readonly fixtures: readonly string[];
}): FixturePlace => mapNameToFixturePlace({ name: request.path, fixtures: request.fixtures });

const mapPathToOutermostFixtureFolder = (request: {
  readonly path: RepoPath;
  readonly fixtures: readonly string[];
}): string => {
  const folders = request.path.split("/").slice(0, -1);
  const outermost = folders.findIndex((folder) => request.fixtures.includes(folder));
  return folders.slice(0, outermost + 1).join("/");
};

export const mapFixtureFilesToFolders = (request: {
  readonly files: readonly RepoPath[];
  readonly fixtures: readonly string[];
}): readonly FixtureFolder[] => {
  const folders = request.files.map((path) =>
    mapPathToOutermostFixtureFolder({ path, fixtures: request.fixtures }),
  );
  return [...new Set(folders)].filter(isRepoPath).map((folder) => ({
    folder,
    files: folders.filter((fileFolder) => fileFolder === folder).length,
  }));
};

export const createUnmatchedFixtures = (request: {
  readonly fixtures: readonly string[];
  readonly trackedNames: readonly string[];
}): readonly string[] =>
  [...new Set(request.fixtures)].filter(
    (fixture) =>
      !USUAL_FIXTURE_FOLDERS.includes(fixture) &&
      request.trackedNames.every(
        (name) => mapNameToFixturePlace({ name, fixtures: [fixture] }) === "checked",
      ),
  );
