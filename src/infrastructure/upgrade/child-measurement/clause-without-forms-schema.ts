import { z } from "zod";

import type { ClauseWithoutForms } from "../../../domain/rule-set/upgrade/version-one-rule-set-fault.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { clauseAddressObjectSchema } from "../discipline-exceptions-folder/clause-address.ts";

export const clauseWithoutFormsSchema = z.strictObject({
  kind: z.literal("clause-without-forms"),
  clause: clauseAddressObjectSchema,
});

export const isClauseWithoutFormsSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof clauseWithoutFormsSchema>>,
  ClauseWithoutForms
> = true;
