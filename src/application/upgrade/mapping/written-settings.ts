import type { SettingsFile } from "../../../domain/settings/settings-file.ts";
import type { VersionTwoSettingsFile } from "../../ports/settings/settings-file-format.ts";

export const createWrittenSettingsFile = (settings: SettingsFile): VersionTwoSettingsFile => ({
  ...settings,
  eslintProjectionKind: "mjs",
  target: undefined,
});
