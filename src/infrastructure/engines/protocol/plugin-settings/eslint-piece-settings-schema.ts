import { z } from "zod";

import type { Equal } from "../runner-module/type-equality.ts";
import { type EslintPieceSettings, REUSED_RULE_SOURCES } from "./eslint-piece-settings-types.ts";
import { pluginModulePathSchema, pluginNamespaceSchema } from "./plugin-source-schema.ts";
import {
  createByEditionSchema,
  optionsByEditionSchema,
  ruleOptionsSchema,
} from "./rule-options.ts";

export type { EslintPieceSettings } from "./eslint-piece-settings-types.ts";
import { checkAddressSchema } from "../runner-module/check-address-schema.ts";

const sharedSettings = {
  pluginNamespace: pluginNamespaceSchema,
  rule: z.string(),
  authoredCheck: checkAddressSchema.exactOptional(),
  options: ruleOptionsSchema.exactOptional(),
  optionsByEdition: optionsByEditionSchema.exactOptional(),
};

const reusedRuleSourceSchema = z.enum(REUSED_RULE_SOURCES);

export const eslintModulePieceSettingsSchema = z.strictObject({
  ...sharedSettings,
  pluginModule: pluginModulePathSchema,
  reuses: z.undefined().optional(),
  reusesByEdition: z.undefined().optional(),
});

export const eslintPieceSettingsSchema = z
  .discriminatedUnion("reuses", [
    eslintModulePieceSettingsSchema,
    z.strictObject({
      ...sharedSettings,
      reuses: reusedRuleSourceSchema,
      reusesByEdition: createByEditionSchema({ setting: reusedRuleSourceSchema }).exactOptional(),
    }),
  ])
  .readonly();

export const isEslintPieceSettingsSchemaEqual: Equal<
  z.output<typeof eslintPieceSettingsSchema>,
  EslintPieceSettings
> = true;
