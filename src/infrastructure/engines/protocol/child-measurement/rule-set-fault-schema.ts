import { z } from "zod";

import type { RuleSetFault } from "../../../../domain/rule-set/rule-set-fault.ts";
import { clauseAddressObjectSchema } from "../../../discipline-exceptions-folder/clause-address.ts";
import { clauseIdSchema, ruleSetNameSchema } from "../../../hone-config-file/identifiers.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { fieldRefusedSchema } from "./field-refused-schema.ts";
import { unconvertedTextSchema } from "./passed-on-text-schema.ts";
import { sourceCaseFaultSchema } from "./source-case-fault-schema.ts";

export const ruleSetFaultSchema = z.discriminatedUnion("kind", [
  unconvertedTextSchema,
  z.strictObject({
    kind: z.literal("clause-cases-refused"),
    faults: z.array(sourceCaseFaultSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("fields-refused"),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({ kind: z.literal("folder-unresolvable"), ruleSet: ruleSetNameSchema }),
  z.strictObject({ kind: z.literal("clause-without-piece"), clause: clauseAddressObjectSchema }),
  z.strictObject({ kind: z.literal("clause-without-examples"), clause: clauseAddressObjectSchema }),
  z.strictObject({ kind: z.literal("clause-without-forms"), clause: clauseAddressObjectSchema }),
  z.strictObject({ kind: z.literal("path-not-in-repository"), file: z.string() }),
  z.strictObject({ kind: z.literal("piece-module-missing"), clause: clauseIdSchema }),
  z.strictObject({
    kind: z.literal("name-without-clause"),
    name: z.string(),
    ruleSet: ruleSetNameSchema,
  }),
]);

export const isRuleSetFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof ruleSetFaultSchema>>,
  RuleSetFault
> = true;
