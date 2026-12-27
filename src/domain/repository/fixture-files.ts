import { USUAL_FIXTURE_FOLDERS } from "../settings/conventions.ts";
import type { FolderFixtures } from "../settings/folder-fixtures.ts";
import type { RepoPath } from "./repo-path-types.ts";
import { isRepoPath } from "./repo-path.ts";
import { findDeepestEntry, type RepositoryFolder } from "./repository-folder.ts";

export type FixturePlace = "fixture" | "checked";

export type FixtureFolder = { readonly folder: RepoPath; readonly files: number };

export type UnmatchedFixture = {
  readonly folders: readonly RepositoryFolder[];
  readonly name: string;
};

const mapNameToFoldersAbove = (name: string): readonly string[] => name.split("/").slice(0, -1);

const findOutermostFixture = (request: {
  readonly name: string;
  readonly fixtures: readonly FolderFixtures[];
}): string | undefined => {
  const names = findDeepestEntry({ name: request.name, entries: request.fixtures })?.names ?? [];
  const folders = mapNameToFoldersAbove(request.name);
  const outermost = folders.findIndex((folder) => names.includes(folder));
  return outermost === -1 ? undefined : folders.slice(0, outermost + 1).join("/");
};

export const mapNameToFixturePlace = (request: {
  readonly name: string;
  readonly fixtures: readonly FolderFixtures[];
}): FixturePlace => (findOutermostFixture(request) === undefined ? "checked" : "fixture");

export const mapPathToFixturePlace = (request: {
  readonly path: RepoPath;
  readonly fixtures: readonly FolderFixtures[];
}): FixturePlace => mapNameToFixturePlace({ name: request.path, fixtures: request.fixtures });

export const mapFixtureFilesToFolders = (request: {
  readonly files: readonly RepoPath[];
  readonly fixtures: readonly FolderFixtures[];
}): readonly FixtureFolder[] => {
  const folders = request.files
    .map((name) => findOutermostFixture({ name, fixtures: request.fixtures }))
    .filter((folder) => folder !== undefined);
  return [...new Set(folders)].filter(isRepoPath).map((folder) => ({
    folder,
    files: folders.filter((fileFolder) => fileFolder === folder).length,
  }));
};

export const createUnmatchedFixtures = (request: {
  readonly fixtures: readonly FolderFixtures[];
  readonly trackedNames: readonly string[];
}): readonly UnmatchedFixture[] => {
  const namesByEntry = Map.groupBy(request.trackedNames, (name) =>
    findDeepestEntry({ name, entries: request.fixtures }),
  );
  return request.fixtures.flatMap((entry) => {
    const above = new Set((namesByEntry.get(entry) ?? []).flatMap(mapNameToFoldersAbove));
    return [...new Set(entry.names)]
      .filter((name) => !USUAL_FIXTURE_FOLDERS.includes(name) && !above.has(name))
      .map((name) => ({ folders: entry.folders, name }));
  });
};
