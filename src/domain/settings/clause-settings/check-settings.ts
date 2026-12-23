import { gatheredOutcomes } from "../../gathered-outcomes.ts";
import type { CheckSettingRefused } from "../../report/malformed-detail.ts";
import type { UnconvertedText } from "../../report/unconverted-text.ts";
import type { Result } from "../../result.ts";
import type { ClauseEditions, Edition } from "../../rule-set/edition-types.ts";
import type { ClauseSettingValues } from "../../runner/runner-module-types.ts";
import { JSON_KIND_NAMES, jsonKindOf, sameJsonValue } from "../json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../json-values/json-value.ts";
import { listedAddressText } from "../listed-address.ts";
import type { GivenCheckSettings } from "../settings-file.ts";
import type { CheckEditions } from "./check-editions.ts";
import {
  type CheckSettingDeclaration,
  type CheckSettingDeclarations,
  createDefaultCheckSettings,
} from "./check-setting-declarations.ts";
import type { CheckSettingValueRefusal } from "./check-setting-refusal.ts";
import {
  type CheckSettingValue,
  type CheckSettingValues,
  createCheckSettingValue,
} from "./check-setting-values.ts";
import { editionPinOf } from "./edition-pin.ts";

export type SettledCheckSettings = {
  readonly checkSettings: CheckSettingValues;
  readonly edition: Edition;
};

export type CheckSettingsFailure = UnconvertedText | CheckSettingRefused;

type SettingFault = CheckSettingValueRefusal | UnconvertedText;

type SettingsRequest = {
  readonly given: GivenCheckSettings | undefined;
  readonly declarations: CheckSettingDeclarations;
  readonly editions: ClauseEditions;
  readonly checkEditions: CheckEditions;
};

const listed = (request: { readonly values: readonly ReadonlyJsonValue[] }): string =>
  request.values.map((choice) => JSON.stringify(choice)).join(", ");

const createSettingsRefusal = (request: {
  readonly given: GivenCheckSettings;
  readonly fault: SettingFault;
}): Result<never, CheckSettingsFailure> => {
  const check = listedAddressText({ address: request.given.address });
  return {
    outcome: "failed",
    error:
      request.fault.kind === "unconverted"
        ? { kind: "unconverted", text: `checkSettings for ${check}: ${request.fault.text}` }
        : { kind: "check-setting-refused", check, refusal: request.fault },
  };
};

const UNPINNED_EDITIONS: Readonly<Record<CheckEditions, (editions: ClauseEditions) => Edition>> = {
  pinned: (editions) => editions.default,
  latest: (editions) => editions.latest,
};

const unpinnedEditionOf = (request: {
  readonly editions: ClauseEditions;
  readonly checkEditions: CheckEditions;
}): Edition => UNPINNED_EDITIONS[request.checkEditions](request.editions);

const createSettledEdition = (
  request: SettingsRequest & {
    readonly given: GivenCheckSettings;
    readonly pin: ReadonlyJsonValue | undefined;
  },
): Result<Edition, CheckSettingsFailure> => {
  if (request.pin === undefined) {
    return { outcome: "ok", value: unpinnedEditionOf(request) };
  }
  const pinned = request.editions.declared.find((edition) => edition === request.pin);
  return pinned === undefined
    ? createSettingsRefusal({
        given: request.given,
        fault: {
          kind: "unconverted",
          text: `edition must be one of ${listed({ values: request.editions.declared })}`,
        },
      })
    : { outcome: "ok", value: pinned };
};

const createSettledValue = (request: {
  readonly name: string;
  readonly given: ReadonlyJsonValue;
  readonly declaration: CheckSettingDeclaration;
}): Result<CheckSettingValue, SettingFault> => {
  const declared = request.declaration.default;
  if (declared.kind !== "value") {
    return createCheckSettingValue({
      name: request.name,
      kind: declared.kind,
      value: request.given,
    });
  }
  const kind = jsonKindOf({ value: declared.value });
  if (jsonKindOf({ value: request.given }) !== kind) {
    return {
      outcome: "failed",
      error: {
        kind: "unconverted",
        text: `${request.name} must be ${JSON_KIND_NAMES[kind]}, as its default is`,
      },
    };
  }
  const choices = request.declaration.declared.choices;
  return choices === undefined ||
    choices.some((choice) => sameJsonValue({ left: choice, right: request.given }) === "same")
    ? { outcome: "ok", value: { kind: "value", value: request.given } }
    : {
        outcome: "failed",
        error: {
          kind: "unconverted",
          text: `${request.name} must be one of ${listed({ values: choices })}`,
        },
      };
};

const createSettledSetting = (request: {
  readonly name: string;
  readonly given: ReadonlyJsonValue;
  readonly declarations: CheckSettingDeclarations;
}): Result<readonly (readonly [string, CheckSettingValue])[], SettingFault> => {
  const declaration = Object.hasOwn(request.declarations, request.name)
    ? request.declarations[request.name]
    : undefined;
  if (declaration === undefined) {
    const taken = Object.keys(request.declarations);
    return {
      outcome: "failed",
      error: {
        kind: "unconverted",
        text: `its check takes no ${request.name}; it takes ${taken.join(", ")}`,
      },
    };
  }
  const settled = createSettledValue({ ...request, declaration });
  return settled.outcome === "failed"
    ? settled
    : { outcome: "ok", value: [[request.name, settled.value]] };
};

const createPieceSettings = (
  request: SettingsRequest & {
    readonly given: GivenCheckSettings;
    readonly rest: ClauseSettingValues | undefined;
  },
): Result<CheckSettingValues, CheckSettingsFailure> => {
  const defaults = createDefaultCheckSettings({ declarations: request.declarations });
  if (request.rest === undefined) {
    return { outcome: "ok", value: defaults };
  }
  if (Object.keys(request.declarations).length === 0) {
    return createSettingsRefusal({
      given: request.given,
      fault: { kind: "unconverted", text: "its check takes no settings" },
    });
  }
  const settled = gatheredOutcomes({
    outcomes: Object.entries(request.rest).map(([name, given]) =>
      createSettledSetting({ name, given, declarations: request.declarations }),
    ),
  });
  return settled.outcome === "failed"
    ? createSettingsRefusal({ given: request.given, fault: settled.error })
    : { outcome: "ok", value: { ...defaults, ...Object.fromEntries(settled.value) } };
};

export const createSettledCheckSettings = (
  request: SettingsRequest,
): Result<SettledCheckSettings, CheckSettingsFailure> => {
  const given = request.given;
  if (given === undefined) {
    return {
      outcome: "ok",
      value: {
        checkSettings: createDefaultCheckSettings({ declarations: request.declarations }),
        edition: unpinnedEditionOf(request),
      },
    };
  }
  const { pin, rest } = editionPinOf({ given: given.values });
  const edition = createSettledEdition({ ...request, given, pin });
  if (edition.outcome === "failed") {
    return edition;
  }
  const checkSettings = createPieceSettings({ ...request, given, rest });
  return checkSettings.outcome === "failed"
    ? checkSettings
    : { outcome: "ok", value: { checkSettings: checkSettings.value, edition: edition.value } };
};
