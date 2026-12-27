import { z } from "zod";

import type { ClauseCatalogueFault } from "../../../domain/language-layer/upgrade/clause-catalogue-fault.ts";
import { checkAddressSchema } from "../../engines/protocol/runner-module/check-address-schema.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { clauseAddressObjectSchema } from "../discipline-exceptions-folder/clause-address.ts";

export const clauseCatalogueFaultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("clause-listed-twice"), clause: clauseAddressObjectSchema }),
  z.strictObject({
    kind: z.literal("clause-checked-twice"),
    symptom: z.string(),
    clause: clauseAddressObjectSchema,
  }),
  z.strictObject({
    kind: z.literal("form-listed-twice"),
    clause: clauseAddressObjectSchema,
    form: z.string(),
  }),
  z.strictObject({ kind: z.literal("clause-unheld"), clause: clauseAddressObjectSchema }),
  z.strictObject({ kind: z.literal("seen-name-unheld"), name: z.string() }),
  z.strictObject({
    kind: z.literal("check-out-of-sight"),
    check: checkAddressSchema,
    clause: clauseAddressObjectSchema,
    symptom: z.string(),
  }),
  z.strictObject({
    kind: z.literal("sighting-unchecked"),
    clause: clauseAddressObjectSchema,
    symptom: z.string(),
  }),
]);

export const isClauseCatalogueFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof clauseCatalogueFaultSchema>>,
  ClauseCatalogueFault
> = true;
