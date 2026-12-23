import { z } from "zod";

import { CHECK_SETTING_KINDS } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import { checkAddressSchema } from "./check-address-schema.ts";

export const settingUndeclaredSchema = z
  .object({
    kind: z.literal("setting-undeclared"),
    pieceRoot: z.string(),
    check: checkAddressSchema,
    settingKind: z.enum(CHECK_SETTING_KINDS),
    setting: z.string(),
  })
  .readonly();

export const settingKindUndeclaredSchema = z
  .object({
    kind: z.literal("setting-kind-undeclared"),
    pieceRoot: z.string(),
    check: checkAddressSchema,
    settingKind: z.enum(CHECK_SETTING_KINDS),
    setting: z.string(),
  })
  .readonly();

export const settingKindUnknownSchema = z
  .object({
    kind: z.literal("setting-kind-unknown"),
    pieceRoot: z.string(),
    check: checkAddressSchema,
    setting: z.string(),
  })
  .readonly();
