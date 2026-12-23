import { z } from "zod";

import type { Equal } from "../runner-module/type-equality.ts";
import { type EslintPieceSettings, REUSED_RULE_SOURCES } from "./eslint-piece-settings-types.ts";
import { pluginModulePathSchema, pluginNamespaceSchema } from "./plugin-source-schema.ts";
import { optionsByEditionSchema, ruleOptionsSchema } from "./rule-options.ts";

export type { EslintPieceSettings } from "./eslint-piece-settings-types.ts";
import { checkAddressSchema } from "../runner-module/check-address-schema.ts";

const sharedSettings = {
  pluginNamespace: pluginNamespaceSchema,
  rule: z.string(),
  authoredCheck: checkAddressSchema.optional(),
  options: ruleOptionsSchema.optional(),
  optionsByEdition: optionsByEditionSchema.optional(),
};

export const eslintModulePieceSettingsSchema = z.strictObject({
  ...sharedSettings,
  pluginModule: pluginModulePathSchema,
  reuses: z.undefined().optional(),
});

export const eslintPieceSettingsSchema = z
  .discriminatedUnion("reuses", [
    eslintModulePieceSettingsSchema,
    z.strictObject({ ...sharedSettings, reuses: z.enum(REUSED_RULE_SOURCES) }),
  ])
  .readonly();

export const isEslintPieceSettingsSchemaEqual: Equal<
  z.output<typeof eslintPieceSettingsSchema>,
  EslintPieceSettings
> = true;
