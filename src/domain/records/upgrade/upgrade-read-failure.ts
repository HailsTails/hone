import type { ContentFileFailure } from "../../content-files/content-file-failure.ts";
import type { RuleSetsFailure } from "../../rule-set/rule-sets-failure.ts";
import type { EngineFailure } from "../../runner/engine-failure.ts";
import type { SettingsFileFailure } from "../../settings/settings-file-failure.ts";

export type UpgradeReadFailure =
  | RuleSetsFailure
  | SettingsFileFailure
  | ContentFileFailure
  | EngineFailure;
