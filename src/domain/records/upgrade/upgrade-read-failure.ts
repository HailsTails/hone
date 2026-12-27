import type { ContentFileFailure } from "../../content-files/content-file-failure.ts";
import type {
  VersionOneFileMalformed,
  VersionOneRuleSetInvalid,
} from "../../report/upgrade/version-one-load-failure.ts";
import type { RuleSetsFailure } from "../../rule-set/rule-sets-failure.ts";
import type { EngineFailure } from "../../runner/engine-failure.ts";
import type { SettingsFileFailure } from "../../settings/settings-file-failure.ts";

export type VersionTwoReadFailure =
  | RuleSetsFailure
  | SettingsFileFailure
  | ContentFileFailure
  | EngineFailure;

export type UpgradeReadFailure =
  | VersionTwoReadFailure
  | VersionOneFileMalformed
  | VersionOneRuleSetInvalid;
