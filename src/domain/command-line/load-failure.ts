import type { ContentFileFailure } from "../content-files/content-file-failure.ts";
import type { VersionOneLoadFailure } from "../report/upgrade/version-one-load-failure.ts";
import type { RepositoryFailure } from "../repository/repository-failure.ts";
import type { RuleSetsFailure } from "../rule-set/rule-sets-failure.ts";
import type { EngineFailure } from "../runner/engine-failure.ts";
import type { SettingsFileFailure } from "../settings/settings-file-failure.ts";
import type { CommandLineFailure } from "./command-line-failure.ts";

export type LoadFailure =
  | VersionOneLoadFailure
  | RuleSetsFailure
  | SettingsFileFailure
  | RepositoryFailure
  | CommandLineFailure
  | ContentFileFailure
  | EngineFailure;
