import { z } from "zod";

import type { VersionOneNamesMalformed } from "../../../domain/report/upgrade/version-one-malformed-detail.ts";
import { fieldRefusedSchema } from "../../engines/protocol/child-measurement/field-refused-schema.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { clauseAddressObjectSchema } from "../discipline-exceptions-folder/clause-address.ts";

const versionOneNamesFaultSchema = z.discriminatedUnion("kind", [
  fieldRefusedSchema,
  z.strictObject({ kind: z.literal("clause-address-malformed"), clause: z.string() }),
  z.strictObject({
    kind: z.literal("check-address-malformed"),
    clause: clauseAddressObjectSchema,
    check: z.string(),
  }),
  z.strictObject({ kind: z.literal("check-named-twice"), check: z.string() }),
  z.strictObject({ kind: z.literal("clause-listed-twice"), clause: clauseAddressObjectSchema }),
  z.strictObject({ kind: z.literal("check-without-anchor"), clause: clauseAddressObjectSchema }),
  z.strictObject({ kind: z.literal("anchor-without-check"), clause: clauseAddressObjectSchema }),
  z.strictObject({
    kind: z.literal("clause-of-another-rule-set"),
    clause: clauseAddressObjectSchema,
  }),
]);

export const versionOneNamesMalformedSchema = z.strictObject({
  kind: z.literal("version-one-names"),
  faults: z.array(versionOneNamesFaultSchema).readonly(),
});

export const isVersionOneNamesMalformedSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof versionOneNamesMalformedSchema>>,
  VersionOneNamesMalformed
> = true;
