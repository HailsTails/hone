import { z } from "zod";

import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import type {
  ClauseSettingDeclaration,
  ClauseSettingDeclarations,
} from "../../../domain/rule-set/rule-set-types.ts";
import type { ClauseSettingValues } from "../../../domain/runner/runner-module-types.ts";
import type { ClauseSettings } from "../../../domain/settings/clause-settings/clause-settings.ts";
import { defaultClauseSettings } from "../../../domain/settings/clause-settings/default-clause-settings.ts";
import { jsonKindOf, sameJsonValue } from "../../../domain/settings/json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import type { ClauseSettingsFault } from "../../../domain/settings/selection/version-one-settings-fault.ts";
import {
  clauseAddressSchema,
  clauseAddressTextSchema,
} from "../../discipline-exceptions-folder/clause-address.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { settingValuesSchema } from "../../hone-config-file/check-settings-wire.ts";

export const clauseSettingsSchema = z
  .record(clauseAddressTextSchema, settingValuesSchema)
  .transform((settings) => Object.entries(settings))
  .pipe(z.array(z.tuple([clauseAddressSchema, settingValuesSchema])));

export const isClauseSettingsEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof clauseSettingsSchema>>,
  ClauseSettings
> = true;

type GivenSetting = { readonly key: string; readonly value: ReadonlyJsonValue };

type TakenSettings = {
  readonly address: ClauseAddress;
  readonly declarations: ClauseSettingDeclarations;
};

const mapSettingToFault = (
  request: TakenSettings & {
    readonly given: GivenSetting;
    readonly declaration: ClauseSettingDeclaration | undefined;
  },
): ClauseSettingsFault | undefined => {
  const { given, declaration } = request;
  const place = { clause: request.address, setting: given.key };
  if (declaration === undefined) {
    return { kind: "setting-not-taken", ...place, taken: Object.keys(request.declarations) };
  }
  const expected = jsonKindOf({ value: declaration.default });
  if (jsonKindOf({ value: given.value }) !== expected) {
    return { kind: "setting-of-another-kind", ...place, expected };
  }
  const { choices } = declaration;
  return choices === undefined ||
    choices.some((choice) => sameJsonValue({ left: choice, right: given.value }) === "same")
    ? undefined
    : { kind: "setting-not-a-choice", ...place, choices };
};

export const mapGivenToClauseSettings = (
  request: TakenSettings & { readonly given: ClauseSettingValues | undefined },
): Result<ClauseSettingValues, ClauseSettingsFault> => {
  const { address, declarations } = request;
  const defaults = defaultClauseSettings(request);
  if (request.given === undefined) return { outcome: "ok", value: defaults };
  if (Object.keys(declarations).length === 0) {
    return { outcome: "failed", error: { kind: "clause-takes-no-settings", clause: address } };
  }
  const fault = Object.entries(request.given)
    .map(([settingName, settingValue]) =>
      mapSettingToFault({
        address,
        declarations,
        given: { key: settingName, value: settingValue },
        declaration: Object.hasOwn(declarations, settingName)
          ? declarations[settingName]
          : undefined,
      }),
    )
    .find((found) => found !== undefined);
  return fault === undefined
    ? { outcome: "ok", value: { ...defaults, ...request.given } }
    : { outcome: "failed", error: fault };
};
