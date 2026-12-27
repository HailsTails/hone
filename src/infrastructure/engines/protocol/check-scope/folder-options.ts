import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import {
  mapFileToDeepestFolder,
  type RepositoryFolder,
} from "../../../../domain/repository/repository-folder.ts";
import type { ReadonlyJsonValue } from "../../../../domain/settings/json-values/json-value.ts";

export type FolderOptions<Option extends ReadonlyJsonValue = ReadonlyJsonValue> = {
  readonly folder: RepositoryFolder;
  readonly options: readonly Option[];
};

type FolderedRule = {
  readonly options: readonly ReadonlyJsonValue[];
  readonly folderOptions?: readonly FolderOptions[];
};

export type FolderGroup<Entry, Rule> = {
  readonly entries: readonly Entry[];
  readonly rules: readonly Rule[];
};

type ListedFolder = RepositoryFolder | undefined;

const createRuleInFolder = <Rule extends FolderedRule>(request: {
  readonly rule: Rule;
  readonly folder: ListedFolder;
}): Rule => {
  const { rule } = request;
  const chosen = rule.folderOptions?.find(({ folder }) => folder === request.folder);
  return chosen === undefined ? rule : { ...rule, options: chosen.options };
};

const mapFoldersToSharedFolders = (request: {
  readonly folders: readonly RepositoryFolder[];
  readonly rules: readonly FolderedRule[];
}): ReadonlyMap<ListedFolder, ListedFolder> => {
  const listed = [undefined, ...request.folders].map((folder) => ({
    folder,
    options: JSON.stringify(
      request.rules.map((rule) => createRuleInFolder({ rule, folder }).options),
    ),
  }));
  return new Map(
    listed.map(({ folder, options }) => [
      folder,
      listed.find((earlier) => earlier.options === options)?.folder,
    ]),
  );
};

export const createFolderGroups = <
  Entry extends { readonly file: RepoPath },
  Rule extends FolderedRule,
>(request: {
  readonly entries: readonly Entry[];
  readonly rules: readonly Rule[];
}): readonly FolderGroup<Entry, Rule>[] => {
  const folders = [
    ...new Set(
      request.rules.flatMap(({ folderOptions = [] }) => folderOptions.map(({ folder }) => folder)),
    ),
  ];
  const sharedFolders = mapFoldersToSharedFolders({ folders, rules: request.rules });
  return folders.length === 0
    ? [request]
    : [
        ...Map.groupBy(request.entries, ({ file }) =>
          sharedFolders.get(mapFileToDeepestFolder({ folders, file })),
        ),
      ].map(([folder, entries]) => ({
        entries,
        rules: request.rules.map((rule) => createRuleInFolder({ rule, folder })),
      }));
};
