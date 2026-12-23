import { z } from "zod";

import type {
  RuleSetLayoutFailure,
  RuleSetsFailure,
} from "../../../../domain/rule-set/rule-sets-failure.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { ruleSetFaultSchema } from "./rule-set-fault-schema.ts";

export const ruleSetLayoutFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rule-set-invalid"),
    path: z.string(),
    fault: ruleSetFaultSchema,
  }),
  z.strictObject({ kind: z.literal("rule-set-not-upgraded"), path: z.string() }),
]);

export const ruleSetsFailureSchema = z.discriminatedUnion("kind", [
  ...ruleSetLayoutFailureSchema.options,
  z.strictObject({ kind: z.literal("unknown-rule-set"), name: z.string() }),
  z.strictObject({
    kind: z.literal("rule-set-half-upgraded"),
    path: z.string(),
    files: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("rule-sets-share-a-check"),
    check: z.string(),
    ruleSets: z.tuple([z.string(), z.string()]).readonly(),
  }),
]);

export const isRuleSetLayoutFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof ruleSetLayoutFailureSchema>>,
  RuleSetLayoutFailure
> = true;

export const isRuleSetsFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof ruleSetsFailureSchema>>,
  RuleSetsFailure
> = true;
