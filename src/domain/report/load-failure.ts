import type { CommandLineFailure } from "../command-line/command-line-failure.ts";
import type { ContentFileFailure, FileReadFailure } from "../content-files/content-file-failure.ts";
import type { RepositoryFailure } from "../repository/repository-failure.ts";
import type { RuleSetLayoutFailure, RuleSetsFailure } from "../rule-set/rule-sets-failure.ts";
import type { EngineFailure } from "../runner/engine-failure.ts";
import type { SettingsFileFailure } from "../settings/settings-file-failure.ts";
import type { VersionOneLoadFailure } from "./version-one-load-failure.ts";

export type LoadFailure =
  | VersionOneLoadFailure
  | RuleSetsFailure
  | SettingsFileFailure
  | RepositoryFailure
  | Exclude<CommandLineFailure, { readonly kind: "not-ready-yet" }>
  | ContentFileFailure
  | EngineFailure;

export type CatalogueReadFailure = FileReadFailure | RuleSetLayoutFailure;

type RemovedKind = "records-in-both-layouts" | "records-unsplittable";

export type VersionTwoLoadFailure = Exclude<LoadFailure, { readonly kind: RemovedKind }>;
