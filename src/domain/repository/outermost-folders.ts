export const createOutermostFolders = <Folder extends string>(request: {
  readonly folders: readonly Folder[];
}): readonly Folder[] =>
  request.folders.filter((folder) =>
    request.folders.every((outer) => !folder.startsWith(`${outer}/`)),
  );
