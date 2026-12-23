import { z } from "zod";

import { EXAMPLE_LISTS } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import type { CheckExamplesFault } from "../../../../domain/rule-set/check-examples-fault.ts";
import { CONVENTION_KEYS } from "../../../../domain/settings/conventions.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { sourceCaseFaultSchema } from "./source-case-fault-schema.ts";

export const checkExamplesFaultSchema = z.discriminatedUnion("kind", [
  ...sourceCaseFaultSchema.options,
  z.strictObject({
    kind: z.literal("example-of-unknown-check"),
    example: z.string(),
    check: z.string(),
  }),
  z.strictObject({ kind: z.literal("shared-example-without-check"), example: z.string() }),
  z.strictObject({
    kind: z.literal("check-without-example"),
    check: z.string(),
    list: z.enum(EXAMPLE_LISTS),
  }),
  z.strictObject({
    kind: z.literal("example-edition-undeclared"),
    example: z.string(),
    edition: z.string(),
    declared: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("example-convention-unread"),
    example: z.string(),
    convention: z.enum(CONVENTION_KEYS),
  }),
]);

export const isCheckExamplesFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof checkExamplesFaultSchema>>,
  CheckExamplesFault
> = true;
