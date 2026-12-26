import { z } from "zod";

import { moduleFileForm } from "../../../../application/ports/host/module-extension.ts";
import { isCheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";
import { isRepoPathText } from "../../../../domain/repository/repo-path.ts";
import type { Equal } from "../runner-module/type-equality.ts";
import { type EslintPieceSettings, REUSED_RULE_SOURCES } from "./eslint-piece-settings-types.ts";
import { PLUGIN_NAMESPACE_SHAPE } from "./plugin-namespace.ts";
import {
  createByEditionSchema,
  optionsByEditionSchema,
  ruleOptionsSchema,
} from "./rule-options.ts";

export type { EslintPieceSettings } from "./eslint-piece-settings-types.ts";

const pieceModulePathSchema = z.string().superRefine((text, context) => {
  if (
    isRepoPathText({ text }) === "not-repo-path" ||
    moduleFileForm({ text }) === "not-module-file"
  ) {
    context.addIssue({
      code: "custom",
      message: "not a path inside the piece folder ending in .ts, or .js in a built install",
    });
  }
});

const pluginNamespaceSchema = z.string().regex(PLUGIN_NAMESPACE_SHAPE);
const sharedSettings = {
  pluginNamespace: pluginNamespaceSchema,
  rule: z.string(),
  authoredCheck: z.string().refine(isCheckAddressText).exactOptional(),
  options: ruleOptionsSchema.exactOptional(),
  optionsByEdition: optionsByEditionSchema.exactOptional(),
};

const reusedRuleSourceSchema = z.enum(REUSED_RULE_SOURCES);

export const eslintModulePieceSettingsSchema = z.strictObject({
  ...sharedSettings,
  pluginModule: pieceModulePathSchema,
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
