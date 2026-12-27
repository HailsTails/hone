import type { RepoPath } from "./repo-path-types.ts";
import { isRepoPath } from "./repo-path.ts";

type RepositoryRoot = ".";

export type RepositoryFolder = RepositoryRoot | RepoPath;

const REPOSITORY_ROOT: RepositoryRoot = ".";

export const isRepositoryFolder = (text: string): text is RepositoryFolder =>
  text === REPOSITORY_ROOT || isRepoPath(text);

const mapFolderToDepth = (folder: RepositoryFolder): number =>
  folder === REPOSITORY_ROOT ? 0 : folder.split("/").length;

export const compareFolderDepths = (request: {
  readonly left: RepositoryFolder;
  readonly right: RepositoryFolder;
}): number => mapFolderToDepth(request.left) - mapFolderToDepth(request.right);

export const mapFileToDeepestFolder = <Folder extends RepositoryFolder>(request: {
  readonly folders: readonly Folder[];
  readonly file: string;
}): Folder | undefined =>
  request.folders
    .filter((folder) => folder === REPOSITORY_ROOT || request.file.startsWith(`${folder}/`))
    .toSorted((left, right) => compareFolderDepths({ left: right, right: left }))[0];

export const findDeepestEntry = <
  Entry extends { readonly folders: readonly RepositoryFolder[] },
>(request: {
  readonly entries: readonly Entry[];
  readonly name: string;
}): Entry | undefined => {
  const deepest = mapFileToDeepestFolder({
    folders: request.entries.flatMap(({ folders }) => folders),
    file: request.name,
  });
  return deepest === undefined
    ? undefined
    : request.entries.find(({ folders }) => folders.includes(deepest));
};
