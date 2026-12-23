import type { Result } from "../../result.ts";
import type { ClauseEditions, Edition } from "../../rule-set/edition-types.ts";
import { listedAddressText } from "../listed-address.ts";
import type { GivenCheckSettings } from "../settings-file.ts";
import type { CheckEditions } from "./check-editions.ts";
import {
  type CheckSettingDeclaration,
  type CheckSettingDeclarations,
  createDefaultCheckSettings,
} from "./check-setting-declarations.ts";
import type { CheckSettingRefusal, CheckSettingRefused } from "./check-setting-refusal.ts";
import {
  type CheckSettingValue,
  type CheckSettingValues,
  createCheckSettingValue,
} from "./check-setting-values.ts";
import { editionPinOf } from "./edition-pin.ts";
import {
  createDeclaredSettings,
  createDeclaredValue,
  type GivenSetting,
} from "./given-settings.ts";
import { createSettledEdition, createUnpinnedEdition } from "./settled-edition.ts";

export type SettledCheckSettings = {
  readonly checkSettings: CheckSettingValues;
  readonly edition: Edition;
};

const createSettledValue = (
  request: GivenSetting<CheckSettingDeclaration>,
): Result<CheckSettingValue, CheckSettingRefusal> => {
  const { setting, given, declaration } = request;
  const { kind } = declaration.default;
  if (kind !== "value") {
    return createCheckSettingValue({ name: setting, kind, value: given });
  }
  const declared = createDeclaredValue({ setting, given, declaration: declaration.declared });
  return declared.outcome === "failed"
    ? declared
    : { outcome: "ok", value: { kind, value: declared.value } };
};

const createPieceSettings = (request: {
  readonly given: GivenCheckSettings["values"] | undefined;
  readonly declarations: CheckSettingDeclarations;
}): Result<CheckSettingValues, CheckSettingRefusal> => {
  const defaults = createDefaultCheckSettings(request);
  if (request.given === undefined) {
    return { outcome: "ok", value: defaults };
  }
  const settled = createDeclaredSettings({
    given: request.given,
    declarations: request.declarations,
    createValue: createSettledValue,
  });
  return settled.outcome === "failed"
    ? settled
    : { outcome: "ok", value: { ...defaults, ...settled.value } };
};

const createSettingsRefusal = (request: {
  readonly given: GivenCheckSettings;
  readonly refusal: CheckSettingRefusal;
}): Result<never, CheckSettingRefused> => ({
  outcome: "failed",
  error: {
    kind: "check-setting-refused",
    check: listedAddressText({ address: request.given.address }),
    refusal: request.refusal,
  },
});

export const createSettledCheckSettings = (request: {
  readonly given: GivenCheckSettings | undefined;
  readonly declarations: CheckSettingDeclarations;
  readonly editions: ClauseEditions;
  readonly checkEditions: CheckEditions;
}): Result<SettledCheckSettings, CheckSettingRefused> => {
  const { given, declarations } = request;
  if (given === undefined) {
    return {
      outcome: "ok",
      value: {
        checkSettings: createDefaultCheckSettings({ declarations }),
        edition: createUnpinnedEdition(request),
      },
    };
  }
  const { pin, rest } = editionPinOf({ given: given.values });
  const edition = createSettledEdition({ ...request, pin });
  if (edition.outcome === "failed") {
    return createSettingsRefusal({ given, refusal: edition.error });
  }
  const checkSettings = createPieceSettings({ given: rest, declarations });
  return checkSettings.outcome === "failed"
    ? createSettingsRefusal({ given, refusal: checkSettings.error })
    : { outcome: "ok", value: { checkSettings: checkSettings.value, edition: edition.value } };
};
