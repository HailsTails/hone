import type {
  MovedItemFile,
  VersionTwoUpgradePorts,
} from "../../application/ports/upgrade/version-two-upgrade.ts";
import {
  type LayersListUpgrade,
  runLayersListUpgrade,
} from "../../application/upgrade/settings-format/layers-list-upgrade.ts";
import type { LoadFailure } from "../../domain/report/load-failure.ts";
import type { UpgradeNeeded } from "../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { SettingsFileFault } from "../../domain/settings/settings-file.ts";

export type VersionTwoUpgrade = {
  readonly layers: LayersListUpgrade;
  readonly moved: readonly MovedItemFile[];
  readonly repoRoot: AbsolutePath;
};

export type VersionTwoUpgradeStop =
  | { readonly stopped: "load-failed"; readonly failure: LoadFailure }
  | { readonly stopped: "upgrade-needed"; readonly failure: UpgradeNeeded };

const createLoadStop = (failure: LoadFailure): Result<never, VersionTwoUpgradeStop> => ({
  outcome: "failed",
  error: { stopped: "load-failed", failure },
});

const mapSettingsFaultToStop = (request: {
  readonly fault: SettingsFileFault;
  readonly path: string;
}): Result<never, VersionTwoUpgradeStop> => {
  const { fault, path } = request;
  switch (fault.kind) {
    case "malformed":
      return createLoadStop({ kind: "file-malformed", path, detail: fault.detail });
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
      return createLoadStop(fault);
    case "layers-object-form":
      return {
        outcome: "failed",
        error: {
          stopped: "upgrade-needed",
          failure: { kind: "upgrade-needed", path, outdated: "layers-object-form" },
        },
      };
  }
};

const upgradeLayers = (
  ports: VersionTwoUpgradePorts,
): Result<LayersListUpgrade, VersionTwoUpgradeStop> => {
  const settings = ports.readSettingsFile();
  if (settings.outcome === "failed") return createLoadStop(settings.error);
  const upgraded = runLayersListUpgrade({
    document: settings.value.document,
    layoutText: settings.value.text,
    settingsFormat: ports.settingsFormat,
  });
  if (upgraded.outcome === "failed")
    return mapSettingsFaultToStop({ fault: upgraded.error, path: settings.value.path });
  if (upgraded.value.kind === "unchanged") return upgraded;
  const written = ports.fileText.write({ path: settings.value.path, text: upgraded.value.text });
  return written.outcome === "failed"
    ? createLoadStop({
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
  if (settings.outcome === "failed") return createLoadStop(settings.error);
  const file = ports.settingsFormat.fileOf({ document: settings.value.document });
  if (file.outcome === "failed")
    return mapSettingsFaultToStop({ fault: file.error, path: settings.value.path });
  const moved = ports.moveRuleSetItems({ ruleSets: file.value.ruleSets });
  return moved.outcome === "failed" ? createLoadStop(moved.error) : moved;
};

export const runVersionTwoUpgrade = (request: {
  readonly ports: VersionTwoUpgradePorts;
  readonly repoRoot: AbsolutePath;
}): Result<VersionTwoUpgrade, VersionTwoUpgradeStop> => {
  const { ports, repoRoot } = request;
  const layers = upgradeLayers(ports);
  if (layers.outcome === "failed") return layers;
  const moved = upgradeRuleSetItems(ports);
  return moved.outcome === "failed"
    ? moved
    : { outcome: "ok", value: { layers: layers.value, moved: moved.value, repoRoot } };
};
