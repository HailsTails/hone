import type { HeadRecord } from "../../../domain/records/upgrade/head-records.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/upgrade/selection/selection-file.ts";
import type { CarriedEntry } from "../records/written-records.ts";
import type { StatedSetting } from "../settings/settings-file-format.ts";

export type VersionOneReading = {
  readonly selection: ConsumerSelectionFile;
  readonly stated: readonly StatedSetting[];
  readonly layoutText: string;
  readonly heads: readonly HeadRecord<CarriedEntry>[];
};

export type VersionOneRecordsRoot =
  | { readonly kind: "repository" }
  | { readonly kind: "folder"; readonly folder: RepoPath };

export type VersionOneFiles = {
  readonly recordsFiles: readonly RepoPath[];
  readonly recordsFolders: readonly RepoPath[];
  readonly recordsRoot: VersionOneRecordsRoot;
  readonly settings: RepoPath;
};
