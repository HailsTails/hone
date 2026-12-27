import type { VersionTwoReadFailure } from "../../../domain/records/upgrade/upgrade-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { DeclaredRuleSet } from "../../../domain/settings/settings-file.ts";
import type { FileTextPort } from "../file-system/file-text-port.ts";
import type { SettingsFileText } from "../settings-sources.ts";
import type { SettingsFileFormat } from "../settings/settings-file-format.ts";

export type MovedItemFile = { readonly path: AbsolutePath };

export type VersionTwoUpgradePorts = {
  readonly readSettingsFile: () => Result<SettingsFileText, VersionTwoReadFailure>;
  readonly fileText: Pick<FileTextPort, "write">;
  readonly settingsFormat: SettingsFileFormat;
  readonly moveRuleSetItems: (request: {
    readonly ruleSets: readonly DeclaredRuleSet[];
  }) => Result<readonly MovedItemFile[], VersionTwoReadFailure>;
};
