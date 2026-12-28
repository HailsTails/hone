import type { RepositoryFolder } from "../repository/repository-folder.ts";

export type FolderFixtures = {
  readonly folders: readonly RepositoryFolder[];
  readonly names: readonly string[];
};
