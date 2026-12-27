import { z } from "zod";

import type { PieceFault } from "../../../../domain/runner/piece-fault.ts";
import {
  UNTYPED_FILE_ANSWERS,
  WALKER_CONTRACTS,
} from "../../../../domain/runner/walker-piece-fault.ts";
import { engineIdSchema, ruleSetNameSchema } from "../../../hone-config-file/identifiers.ts";
import { settingDeclarationRefusedSchema } from "../child-measurement/check-setting-refusal-schema.ts";
import { fieldRefusedSchema } from "../child-measurement/field-refused-schema.ts";
import {
  jsonTextSchema,
  unconvertedTextSchema,
} from "../child-measurement/passed-on-text-schema.ts";
import { pieceDeclarationFaultSchema } from "../child-measurement/piece-declaration-fault-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "./type-equality.ts";

const unownedNamespace = {
  namespace: z.string(),
  ruleSet: ruleSetNameSchema,
  prefix: z.string(),
};

const reusedRule = { reuses: z.string(), rule: z.string() };

export const pieceFaultSchema = z.discriminatedUnion("kind", [
  ...pieceDeclarationFaultSchema.options,
  z.strictObject({ kind: z.literal("piece-text"), text: z.string() }),
  jsonTextSchema,
  unconvertedTextSchema,
  settingDeclarationRefusedSchema,
  z.strictObject({ kind: z.literal("plugin-unloadable"), path: z.string(), detail: z.string() }),
  z.strictObject({
    kind: z.literal("plugin-invalid"),
    path: z.string(),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("piece-module-unloadable"),
    path: z.string(),
    detail: z.string(),
  }),
  z.strictObject({
    kind: z.literal("walker-answer-refused"),
    contract: z.enum(WALKER_CONTRACTS),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({ kind: z.literal("typed-answer-without-types") }),
  z.strictObject({
    kind: z.literal("untyped-answer-with-types"),
    answered: z.enum(UNTYPED_FILE_ANSWERS),
  }),
  z.strictObject({ kind: z.literal("hit-outside-bindings"), check: z.string() }),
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
  z.strictObject({ kind: z.literal("oxlint-plugin-on-team-check"), address: z.string() }),
  z.strictObject({ kind: z.literal("oxlint-naming-options-typed"), address: z.string() }),
  z.strictObject({
    kind: z.literal("oxlint-rule-reads-no-types"),
    rule: z.string(),
    untyped: z.array(z.string()).readonly(),
  }),
  z.strictObject({ kind: z.literal("root-not-absolute") }),
  z.strictObject({ kind: z.literal("on-another-root") }),
  z.strictObject({ kind: z.literal("namespace-held-by-hone"), ...unownedNamespace }),
  z.strictObject({ kind: z.literal("namespace-not-owned"), ...unownedNamespace }),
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
