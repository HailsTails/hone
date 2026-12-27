import { z } from "zod";

import {
  FIELD_TYPES,
  type FieldRefused,
  TEXT_FORMS,
} from "../../../../domain/report/field-refused.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

const fieldRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("missing") }),
  z.strictObject({ kind: z.literal("wrong-type"), type: z.enum(FIELD_TYPES) }),
  z.strictObject({ kind: z.literal("text-too-short"), minimum: z.number() }),
  z.strictObject({ kind: z.literal("list-too-short"), minimum: z.number() }),
  z.strictObject({ kind: z.literal("list-too-long"), maximum: z.number() }),
  z.strictObject({ kind: z.literal("number-too-small"), minimum: z.number() }),
  z.strictObject({
    kind: z.literal("value-not-allowed"),
    allowed: z.array(z.union([z.string(), z.number()])).readonly(),
  }),
  z.strictObject({ kind: z.literal("text-misformed"), form: z.enum(TEXT_FORMS) }),
  z.strictObject({ kind: z.literal("fits-no-form") }),
  z.strictObject({ kind: z.literal("key-not-allowed") }),
  z.strictObject({ kind: z.literal("key-renamed"), to: z.string() }),
]);

export const fieldRefusedSchema = z.strictObject({
  kind: z.literal("field-refused"),
  path: z.array(z.union([z.string(), z.number()])).readonly(),
  refusal: fieldRefusalSchema,
});

export const isFieldRefusedSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof fieldRefusedSchema>>,
  FieldRefused
> = true;
