import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { SettingsFileName } from "../../../domain/settings/settings-file-name-types.ts";

export type PlannedRepoFile = { readonly file: RepoPath | SettingsFileName; readonly text: string };
