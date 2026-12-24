import type { Result } from "../../../../../domain/result.ts";
import {
  CHECK_SETTING_KINDS,
  type CheckSettingKind,
} from "../../../../../domain/rule-set/authored-rule-set-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import {
  type CheckSettingValue,
  readCheckSettingValue,
  type SettingValueOfKind,
} from "../../../../../domain/settings/clause-settings/check-setting-values.ts";

export const mapTextToCheckSettingKind = (request: {
  readonly text: string;
}): CheckSettingKind | undefined =>
  CHECK_SETTING_KINDS.find((settingKind) => settingKind === request.text);

const mapUnreadSettingToFailureKind = (request: {
  readonly setting: CheckSettingValue | undefined;
  readonly kind: CheckSettingKind;
}): "setting-undeclared" | "setting-kind-undeclared" =>
  request.setting !== undefined && request.setting.kind === "value" && request.kind !== "value"
    ? "setting-kind-undeclared"
    : "setting-undeclared";

export const readCheckSetting = <Kind extends CheckSettingKind>(request: {
  readonly binding: CheckBinding;
  readonly name: string;
  readonly kind: Kind;
}): Result<SettingValueOfKind[Kind], PieceFailure> => {
  const { binding, name, kind } = request;
  const reading = { pieceRoot: binding.pieceRoot, check: binding.address, setting: name };
  if (mapTextToCheckSettingKind({ text: kind }) === undefined) {
    return { outcome: "failed", error: { kind: "setting-kind-unknown", ...reading } };
  }
  const setting = Object.hasOwn(binding.settingValues, name)
    ? binding.settingValues[name]
    : undefined;
  const settingValue = setting === undefined ? undefined : readCheckSettingValue({ setting, kind });
  return settingValue === undefined
    ? {
        outcome: "failed",
        error: {
          kind: mapUnreadSettingToFailureKind({ setting, kind }),
          ...reading,
          settingKind: kind,
        },
      }
    : { outcome: "ok", value: settingValue };
};
