import type { RepoPath } from "../repository/repo-path-types.ts";

export type VendoredFolder = {
  readonly folder: RepoPath;
  readonly outsideParty: string;
  readonly version: string;
};

export type VendoredFolderSinceBase = {
  readonly folder: RepoPath;
  readonly outsideParty: string;
  readonly version: string;
  readonly versionAtBase: string;
};
