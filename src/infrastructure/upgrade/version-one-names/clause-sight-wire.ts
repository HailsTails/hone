import { z } from "zod";

import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import {
  catalogueNameSchema,
  textSchema,
} from "../../content-files/symptom-catalogues/symptom-catalogue-wire.ts";

export const sightWireSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("one-symptom"), symptom: catalogueNameSchema }),
  z.strictObject({
    kind: z.literal("symptom-by-form"),
    forms: z
      .array(z.strictObject({ form: textSchema, symptom: catalogueNameSchema }))
      .min(1)
      .readonly(),
  }),
  z.strictObject({
    kind: z.literal("method"),
    recipe: catalogueNameSchema,
    outcomeSeenBy: z.array(catalogueNameSchema).min(1).readonly(),
  }),
  z.strictObject({ kind: z.literal("outside-the-cases") }),
]);

export type SightWire = z.infer<typeof sightWireSchema>;

export type SightedClause = { readonly clause: ClauseAddress; readonly sight: SightWire };
