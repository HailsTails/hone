import { z } from "zod";

import { moduleFileForm } from "../../../../application/ports/host/module-extension.ts";
import { isCheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";
import type { TextForm } from "../../../../domain/report/field-refused.ts";
import { isRepoPathText } from "../../../../domain/repository/repo-path.ts";
import { createBrandedTextSchema } from "../../../content-files/branded-schema.ts";
import type { Equal } from "../runner-module/type-equality.ts";
import { type EslintPieceSettings, REUSED_RULE_SOURCES } from "./eslint-piece-settings-types.ts";
import { PLUGIN_NAMESPACE_SHAPE } from "./plugin-namespace.ts";
import {
  createByEditionSchema,
  optionsByEditionSchema,
  ruleOptionsSchema,
} from "./rule-options.ts";

export type { EslintPieceSettings } from "./eslint-piece-settings-types.ts";

const pieceModulePathSchema = z.stringFormat<TextForm>(
  "piece-module",
  (text) =>
    isRepoPathText({ text }) === "repo-path" && moduleFileForm({ text }) !== "not-module-file",
);

const checkAddressTextSchema = createBrandedTextSchema({
  text: z.string(),
  isBranded: isCheckAddressText,
  form: "check-address",
});
const sharedSettings = {
  pluginNamespace: z.stringFormat<TextForm>("catalogue-name", PLUGIN_NAMESPACE_SHAPE),
  rule: z.string(),
  authoredCheck: checkAddressTextSchema.optional(),
  options: ruleOptionsSchema.optional(),
  optionsByEdition: optionsByEditionSchema.optional(),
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
      reusesByEdition: createByEditionSchema({ setting: reusedRuleSourceSchema }).optional(),
    }),
  ])
  .readonly();

export const isEslintPieceSettingsSchemaEqual: Equal<
  z.output<typeof eslintPieceSettingsSchema>,
  EslintPieceSettings
> = true;
