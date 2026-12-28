import { mapFileToDeepestFolder, type RepositoryFolder } from "../repository/repository-folder.ts";

export type FolderFixtures = {
  readonly folders: readonly RepositoryFolder[];
  readonly names: readonly string[];
};

export const findFolderFixtures = (request: {
  readonly name: string;
  readonly fixtures: readonly FolderFixtures[];
}): FolderFixtures | undefined => {
  const deepest = mapFileToDeepestFolder({
    folders: request.fixtures.flatMap(({ folders }) => folders),
    file: request.name,
  });
  return deepest === undefined
    ? undefined
    : request.fixtures.find(({ folders }) => folders.includes(deepest));
};
