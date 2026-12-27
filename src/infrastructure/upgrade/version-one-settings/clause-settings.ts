import { z } from "zod";

import type { Result } from "../../../domain/result.ts";
import type { CheckSettingDeclarations } from "../../../domain/rule-set/rule-set-types.ts";
import type { GivenSettingRefusal } from "../../../domain/settings/check-settings/check-setting-refusal.ts";
import {
  createDeclaredSettings,
  createDeclaredValue,
} from "../../../domain/settings/check-settings/given-settings.ts";
import type { JsonSettingValues } from "../../../domain/settings/check-settings/json-setting-values.ts";
import type { ClauseSettings } from "../../../domain/settings/upgrade/clause-settings.ts";
import { createDefaultClauseSettings } from "../../../domain/settings/upgrade/default-clause-settings.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { settingValuesSchema } from "../../hone-config-file/check-settings-wire.ts";
import {
  clauseAddressSchema,
  clauseAddressTextSchema,
} from "../discipline-exceptions-folder/clause-address.ts";

export const clauseSettingsSchema = z
  .record(clauseAddressTextSchema, settingValuesSchema)
  .transform((settings) => Object.entries(settings))
  .pipe(z.array(z.tuple([clauseAddressSchema, settingValuesSchema])));

export const isClauseSettingsEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof clauseSettingsSchema>>,
  ClauseSettings
> = true;

export const mapGivenToClauseSettings = (request: {
  readonly declarations: CheckSettingDeclarations;
  readonly given: JsonSettingValues | undefined;
}): Result<JsonSettingValues, GivenSettingRefusal> => {
  const { declarations, given } = request;
  const defaults = createDefaultClauseSettings({ declarations });
  if (given === undefined) return { outcome: "ok", value: defaults };
  const settled = createDeclaredSettings({
    given,
    declarations,
    createValue: createDeclaredValue,
  });
  return settled.outcome === "failed"
    ? settled
    : { outcome: "ok", value: { ...defaults, ...settled.value } };
};
