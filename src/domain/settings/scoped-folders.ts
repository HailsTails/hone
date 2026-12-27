import type { RepoPath } from "../repository/repo-path-types.ts";
import type { RepositoryFolder } from "../repository/repository-folder.ts";
import type { ConventionKey, Conventions } from "./conventions.ts";

type FolderScopedKeys = readonly [
  Extract<ConventionKey, "testFiles">,
  Extract<ConventionKey, "fixtures">,
  Extract<ConventionKey, "casing">,
  Extract<ConventionKey, "vendored">,
];

export type FolderScopedKey = FolderScopedKeys[number];

export const FOLDER_SCOPED_KEYS: FolderScopedKeys = ["testFiles", "fixtures", "casing", "vendored"];

export type ScopedFolder = { readonly key: FolderScopedKey; readonly folder: RepoPath };

export type ScopedConventions = Pick<Conventions, FolderScopedKey>;

const mapEntriesToScopedFolders = (request: {
  readonly key: FolderScopedKey;
  readonly entries: readonly { readonly folders: readonly RepositoryFolder[] }[];
}): readonly ScopedFolder[] =>
  request.entries.flatMap(({ folders }) =>
    folders.flatMap((folder) => (folder === "." ? [] : [{ key: request.key, folder }])),
  );

export const mapConventionsToScopedFolders = (
  conventions: ScopedConventions,
): readonly ScopedFolder[] => [
  ...(conventions.testFiles.inFolders ?? []).map(({ within }): ScopedFolder => ({
    key: "testFiles",
    folder: within,
  })),
  ...mapEntriesToScopedFolders({ key: "fixtures", entries: conventions.fixtures }),
  ...mapEntriesToScopedFolders({ key: "casing", entries: conventions.casing }),
  ...conventions.vendored.map(({ folder }): ScopedFolder => ({ key: "vendored", folder })),
];
