import { z } from "zod";

import { CHECK_SETTING_KINDS } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import type {
  CheckSettingRefused,
  SettingDeclarationRefused,
} from "../../../../domain/settings/check-settings/check-setting-refusal.ts";
import { JSON_KINDS } from "../../../../domain/settings/json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../../../../domain/settings/json-values/json-value.ts";
import type {
  DeepReadonly,
  DeepReadonlyKeepingTuples,
  Equal,
} from "../runner-module/type-equality.ts";

const readonlyJsonSchema: z.ZodType<ReadonlyJsonValue, ReadonlyJsonValue> = z.json();

export const declaredSettingRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("edition-undeclared"),
    declared: z.array(z.string()).readonly(),
  }),
  z.strictObject({ kind: z.literal("settings-not-taken") }),
  z.strictObject({
    kind: z.literal("setting-not-taken"),
    setting: z.string(),
    taken: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("setting-of-another-kind"),
    setting: z.string(),
    expected: z.enum(JSON_KINDS),
  }),
  z.strictObject({
    kind: z.literal("setting-not-a-choice"),
    setting: z.string(),
    choices: z.array(readonlyJsonSchema).readonly(),
  }),
]);

const checkSettingValueRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("not-a-text-list"), setting: z.string() }),
  z.strictObject({
    kind: z.literal("not-a-pattern"),
    setting: z.string(),
    entry: z.string(),
    engine: z.strictObject({
      kind: z.literal("parser-text"),
      parser: z.literal("regular-expression"),
      text: z.string(),
    }),
  }),
  z.strictObject({
    kind: z.literal("not-a-located-pattern-list"),
    setting: z.string(),
    given: readonlyJsonSchema,
  }),
]);

const checkSettingDeclarationRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("kind-disagrees"),
    setting: z.string(),
    declared: z.enum(CHECK_SETTING_KINDS),
    implementation: z.enum(CHECK_SETTING_KINDS),
  }),
  z.strictObject({
    kind: z.literal("choices-on-a-list"),
    setting: z.string(),
    settingKind: z.enum(CHECK_SETTING_KINDS).exclude(["value"]),
  }),
  z.strictObject({ kind: z.literal("default-refused"), refusal: checkSettingValueRefusalSchema }),
]);

export const checkSettingRefusedSchema = z.strictObject({
  kind: z.literal("check-setting-refused"),
  check: z.string(),
  refusal: z.discriminatedUnion("kind", [
    checkSettingValueRefusalSchema,
    declaredSettingRefusalSchema,
  ]),
});

export const settingDeclarationRefusedSchema = z.strictObject({
  kind: z.literal("setting-declaration-refused"),
  check: z.string(),
  refusal: checkSettingDeclarationRefusalSchema,
});

export const isCheckSettingRefusedSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof checkSettingRefusedSchema>>,
  CheckSettingRefused
> = true;

export const isSettingDeclarationRefusedSchemaEqual: Equal<
  DeepReadonly<z.output<typeof settingDeclarationRefusedSchema>>,
  SettingDeclarationRefused
> = true;
