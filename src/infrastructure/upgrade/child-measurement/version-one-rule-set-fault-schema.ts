import { z } from "zod";

import type { VersionOneRuleSetFault } from "../../../domain/rule-set/upgrade/version-one-rule-set-fault.ts";
import { sourceCaseFaultSchema } from "../../engines/protocol/child-measurement/source-case-fault-schema.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { ruleSetNameSchema } from "../../hone-config-file/identifiers.ts";
import { clauseAddressObjectSchema } from "../discipline-exceptions-folder/clause-address.ts";
import { clauseIdSchema } from "../version-one-rule-sets/version-one-identifier-schemas.ts";

export const versionOneRuleSetFaultSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("clause-cases-refused"),
    faults: z.array(sourceCaseFaultSchema).readonly(),
  }),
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

export const isVersionOneRuleSetFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof versionOneRuleSetFaultSchema>>,
  VersionOneRuleSetFault
> = true;
