import { z } from "zod";

import type { MeasurementFault } from "../../../../domain/report/measurement-fault.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { executionFailureSchema } from "./execution-failure-schema.ts";
import { fieldRefusedSchema } from "./field-refused-schema.ts";
import { jsonTextSchema } from "./passed-on-text-schema.ts";

const refusedFieldsSchema = z.array(fieldRefusedSchema).readonly();

const endedChild = { status: z.number(), stderr: z.string() };

export const measurementFaultSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("measurement-arguments-refused"),
    fields: refusedFieldsSchema,
  }),
  z.strictObject({ kind: z.literal("measurement-tree-unparseable"), detail: jsonTextSchema }),
  z.strictObject({ kind: z.literal("measurement-tree-refused"), fields: refusedFieldsSchema }),
  z.strictObject({
    kind: z.literal("measurement-reply-unparseable"),
    ...endedChild,
    detail: jsonTextSchema,
  }),
  z.strictObject({
    kind: z.literal("measurement-reply-refused"),
    ...endedChild,
    fields: refusedFieldsSchema,
  }),
  z.strictObject({ kind: z.literal("measurement-unfinished"), failure: executionFailureSchema }),
]);

export const isMeasurementFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof measurementFaultSchema>>,
  MeasurementFault
> = true;
