import { z } from "zod";

import type { SourceCaseFault } from "../../../../domain/rule-set/source-case-fault.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { fieldRefusedSchema } from "./field-refused-schema.ts";

export const layersFaultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("layer-named-twice"), layer: z.string() }),
  z.strictObject({ kind: z.literal("layer-folder-listed-twice"), folder: z.string() }),
  z.strictObject({
    kind: z.literal("later-layer-reached"),
    layer: z.string(),
    reached: z.string(),
  }),
  z.strictObject({
    kind: z.literal("layer-reached-twice"),
    layer: z.string(),
    reached: z.string(),
  }),
]);

export const sourceCaseFaultSchema = z.discriminatedUnion("kind", [
  fieldRefusedSchema,
  z.strictObject({
    kind: z.literal("case-layers-refused"),
    sourceCase: z.string(),
    fault: layersFaultSchema,
  }),
]);

export const isSourceCaseFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof sourceCaseFaultSchema>>,
  SourceCaseFault
> = true;
