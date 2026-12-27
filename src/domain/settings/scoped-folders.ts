import type { RepoPath } from "../repository/repo-path-types.ts";
import type { ConventionKey, Conventions } from "./conventions.ts";

type FolderScopedKeys = readonly [
  Extract<ConventionKey, "testFiles">,
  Extract<ConventionKey, "casing">,
];

export type FolderScopedKey = FolderScopedKeys[number];

export const FOLDER_SCOPED_KEYS: FolderScopedKeys = ["testFiles", "casing"];

export type ScopedFolder = { readonly key: FolderScopedKey; readonly folder: RepoPath };

export const mapConventionsToScopedFolders = (
  conventions: Pick<Conventions, FolderScopedKey>,
): readonly ScopedFolder[] => [
  ...(conventions.testFiles.inFolders ?? []).map(({ within }): ScopedFolder => ({
    key: "testFiles",
    folder: within,
  })),
  ...conventions.casing.flatMap(({ folders }) =>
    folders.flatMap((folder): readonly ScopedFolder[] =>
      folder === "." ? [] : [{ key: "casing", folder }],
    ),
  ),
];
