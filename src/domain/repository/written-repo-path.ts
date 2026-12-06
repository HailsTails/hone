import type { RecordsFolderName } from "../records/hone-records/records-folder-name-types.ts";
import type {
  SettingsFileName,
  VersionOneProjectionFileName,
} from "../settings/settings-file-name-types.ts";
import type { StaticRepoPath } from "./repo-path-of.ts";

export type WrittenRepoPath = StaticRepoPath<
  SettingsFileName | VersionOneProjectionFileName | RecordsFolderName
>;
