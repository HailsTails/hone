import { z } from "zod";

import type { RuleSetFault } from "../../../../domain/rule-set/rule-set-fault.ts";
import { ruleSetNameSchema } from "../../../hone-config-file/identifiers.ts";
import { versionOneRuleSetFaultSchema } from "../../../upgrade/child-measurement/version-one-rule-set-fault-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { fieldRefusedSchema } from "./field-refused-schema.ts";

export const ruleSetFaultSchema = z.discriminatedUnion("kind", [
  ...versionOneRuleSetFaultSchema.options,
  z.strictObject({
    kind: z.literal("fields-refused"),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({ kind: z.literal("folder-unresolvable"), ruleSet: ruleSetNameSchema }),
]);

export const isRuleSetFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof ruleSetFaultSchema>>,
  RuleSetFault
> = true;
