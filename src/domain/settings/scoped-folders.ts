import type { RepoPath } from "../repository/repo-path-types.ts";
import type { ConventionKey, Conventions } from "./conventions.ts";

export type FolderScopedKey = Extract<ConventionKey, "casing">;

export type ScopedFolder = { readonly key: FolderScopedKey; readonly folder: RepoPath };

export const mapConventionsToScopedFolders = (
  conventions: Pick<Conventions, FolderScopedKey>,
): readonly ScopedFolder[] =>
  conventions.casing.flatMap(({ folders }) =>
    folders.flatMap((folder): readonly ScopedFolder[] =>
      folder === "." ? [] : [{ key: "casing", folder }],
    ),
  );
