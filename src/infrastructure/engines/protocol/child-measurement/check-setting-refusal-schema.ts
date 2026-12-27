import { z } from "zod";

import { CHECK_SETTING_KINDS } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import type {
  CheckSettingRefused,
  SettingDeclarationRefused,
} from "../../../../domain/settings/clause-settings/check-setting-refusal.ts";
import type { DeepReadonly, Equal } from "../runner-module/type-equality.ts";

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
  refusal: checkSettingValueRefusalSchema,
});

export const settingDeclarationRefusedSchema = z.strictObject({
  kind: z.literal("setting-declaration-refused"),
  check: z.string(),
  refusal: checkSettingDeclarationRefusalSchema,
});

export const isCheckSettingRefusedSchemaEqual: Equal<
  DeepReadonly<z.output<typeof checkSettingRefusedSchema>>,
  CheckSettingRefused
> = true;

export const isSettingDeclarationRefusedSchemaEqual: Equal<
  DeepReadonly<z.output<typeof settingDeclarationRefusedSchema>>,
  SettingDeclarationRefused
> = true;
