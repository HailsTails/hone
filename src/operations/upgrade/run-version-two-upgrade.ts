import type {
  MovedItemFile,
  VersionTwoUpgradePorts,
} from "../../application/ports/upgrade/version-two-upgrade.ts";
import {
  runSettingsFormUpgrade,
  type SettingsFormUpgrade,
} from "../../application/upgrade/settings-format/settings-form-upgrade.ts";
import { createRunLoadFailure, type RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { VersionTwoReadFailure } from "../../domain/report/upgrade/upgrade-read-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { RewrittenSetting } from "../../domain/settings/conventions.ts";
import type { SettingsFileFault } from "../../domain/settings/settings-file.ts";

export type VersionTwoUpgrade = {
  readonly rewritten: readonly RewrittenSetting[];
  readonly moved: readonly MovedItemFile[];
  readonly repoRoot: AbsolutePath;
};

export type VersionTwoUpgradeStop = VersionTwoReadFailure;

const createStop = (stop: VersionTwoUpgradeStop): Result<never, VersionTwoUpgradeStop> => ({
  outcome: "failed",
  error: stop,
});

const mapSettingsFaultToStop = (request: {
  readonly fault: SettingsFileFault;
  readonly path: string;
}): Result<never, VersionTwoUpgradeStop> => {
  const { fault, path } = request;
  switch (fault.kind) {
    case "malformed":
      return createStop({
        kind: "file-malformed",
        path,
        detail: { kind: "settings-file", faults: fault.faults },
      });
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
      return createStop(fault);
    case "layers-object-form":
      return createStop({ kind: "upgrade-needed", path, outdated: "layers-object-form" });
  }
};

const upgradeSettingsForm = (
  ports: VersionTwoUpgradePorts,
): Result<SettingsFormUpgrade, VersionTwoUpgradeStop> => {
  const settings = ports.readSettingsFile();
  if (settings.outcome === "failed") return createStop(settings.error);
  const upgraded = runSettingsFormUpgrade({
    document: settings.value.document,
    layoutText: settings.value.text,
    settingsFormat: ports.settingsFormat,
  });
  if (upgraded.outcome === "failed")
    return mapSettingsFaultToStop({ fault: upgraded.error, path: settings.value.path });
  if (upgraded.value.kind === "unchanged") return upgraded;
  const written = ports.fileText.write({ path: settings.value.path, text: upgraded.value.text });
  return written.outcome === "failed"
    ? createStop({
        kind: "file-unwritable",
        path: written.error.path,
        detail: written.error.detail,
      })
    : upgraded;
};

const upgradeRuleSetItems = (
  ports: VersionTwoUpgradePorts,
): Result<readonly MovedItemFile[], VersionTwoUpgradeStop> => {
  const settings = ports.readSettingsFile();
  if (settings.outcome === "failed") return createStop(settings.error);
  const file = ports.settingsFormat.fileOf({ document: settings.value.document });
  if (file.outcome === "failed")
    return mapSettingsFaultToStop({ fault: file.error, path: settings.value.path });
  const moved = ports.moveRuleSetItems({ ruleSets: file.value.ruleSets });
  return moved.outcome === "failed" ? createStop(moved.error) : moved;
};

const createVersionTwoUpgrade = (request: {
  readonly ports: VersionTwoUpgradePorts;
  readonly repoRoot: AbsolutePath;
}): Result<VersionTwoUpgrade, VersionTwoUpgradeStop> => {
  const { ports, repoRoot } = request;
  const form = upgradeSettingsForm(ports);
  if (form.outcome === "failed") return form;
  const moved = upgradeRuleSetItems(ports);
  return moved.outcome === "failed"
    ? moved
    : {
        outcome: "ok",
        value: {
          rewritten: form.value.kind === "unchanged" ? [] : form.value.settings,
          moved: moved.value,
          repoRoot,
        },
      };
};

export const runVersionTwoUpgrade = (request: {
  readonly ports: VersionTwoUpgradePorts;
  readonly repoRoot: AbsolutePath;
}): Result<VersionTwoUpgrade, RunLoadFailure> => {
  const upgraded = createVersionTwoUpgrade(request);
  return upgraded.outcome === "failed"
    ? { outcome: "failed", error: createRunLoadFailure({ source: upgraded.error }) }
    : upgraded;
};
