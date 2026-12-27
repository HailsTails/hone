import { z } from "zod";

import type { PieceFault } from "../../../../domain/runner/piece-fault.ts";
import { engineIdSchema } from "../../../hone-config-file/identifiers.ts";
import { settingDeclarationRefusedSchema } from "../child-measurement/check-setting-refusal-schema.ts";
import { fieldRefusedSchema } from "../child-measurement/field-refused-schema.ts";
import {
  parserTextSchema,
  unconvertedTextSchema,
} from "../child-measurement/passed-on-text-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "./type-equality.ts";

const reusedRule = { reuses: z.string(), rule: z.string() };

export const pieceFaultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("piece-text"), text: z.string() }),
  parserTextSchema,
  unconvertedTextSchema,
  settingDeclarationRefusedSchema,
  z.strictObject({ kind: z.literal("plugin-unloadable"), path: z.string(), detail: z.string() }),
  z.strictObject({
    kind: z.literal("plugin-invalid"),
    path: z.string(),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("settings-refused"),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("check-on-another-engine"),
    address: z.string(),
    engine: engineIdSchema,
    runner: engineIdSchema,
  }),
  z.strictObject({ kind: z.literal("root-not-absolute") }),
  z.strictObject({ kind: z.literal("on-another-root") }),
  z.strictObject({ kind: z.literal("namespace-reserved"), namespace: z.string() }),
  z.strictObject({
    kind: z.literal("rule-selected-twice"),
    namespace: z.string(),
    rule: z.string(),
  }),
  z.strictObject({ kind: z.literal("piece-rule-missing"), rule: z.string() }),
  z.strictObject({ kind: z.literal("rule-missing"), ...reusedRule }),
  z.strictObject({ kind: z.literal("source-unread"), ...reusedRule }),
  z.strictObject({ kind: z.literal("rule-needs-types"), ...reusedRule }),
]);

export const isPieceFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof pieceFaultSchema>>,
  PieceFault
> = true;
