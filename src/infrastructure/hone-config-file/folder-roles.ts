import {
  mapFileToDeepestFolder,
  type RepositoryFolder,
} from "../../domain/repository/repository-folder.ts";
import type { FolderRolesFault } from "../../domain/settings/settings-fault.ts";

export type FolderNamesEntry = {
  readonly folders: readonly RepositoryFolder[];
  readonly names: readonly string[];
};

const findNamesInFolder = (request: {
  readonly folder: RepositoryFolder;
  readonly entries: readonly FolderNamesEntry[];
}): readonly string[] => {
  const { folder, entries } = request;
  const governing = mapFileToDeepestFolder({
    folders: entries.flatMap(({ folders }) => folders),
    file: folder === "." ? "" : `${folder}/`,
  });
  return entries
    .filter(({ folders }) => folders.some((listed) => listed === governing))
    .flatMap(({ names }) => names);
};

export const mapFolderRolesToFaults = (request: {
  readonly testFolders: readonly FolderNamesEntry[];
  readonly fixtures: readonly FolderNamesEntry[];
}): readonly FolderRolesFault[] => {
  const { testFolders, fixtures } = request;
  const listed = new Set([...testFolders, ...fixtures].flatMap(({ folders }) => folders));
  const inBothRoles = new Set(
    [...listed].flatMap((folder) => {
      const testNames = findNamesInFolder({ folder, entries: testFolders });
      return findNamesInFolder({ folder, entries: fixtures }).filter((name) =>
        testNames.includes(name),
      );
    }),
  );
  return [...inBothRoles].map((folder) => ({ kind: "folder-in-two-roles", folder }));
};
