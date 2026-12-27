import { z } from "zod";

import type { ToolFault } from "../../../../domain/runner/tool-fault.ts";
import { unconvertedTextSchema } from "../child-measurement/passed-on-text-schema.ts";
import { pieceFaultSchema } from "./piece-fault-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "./type-equality.ts";

export const toolFaultSchema = z.discriminatedUnion("kind", [
  unconvertedTextSchema,
  z.strictObject({
    kind: z.literal("piece-unreadable"),
    pieceFile: z.string(),
    detail: z.string(),
  }),
  z.strictObject({
    kind: z.literal("piece-unbuilt"),
    pieceFile: z.string(),
    fault: pieceFaultSchema,
  }),
  z.strictObject({ kind: z.literal("check-rule-missing"), ruleId: z.string() }),
  z.strictObject({
    kind: z.literal("namespace-plugin-unbuilt"),
    namespace: z.string(),
    fault: pieceFaultSchema,
  }),
]);

export const isToolFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof toolFaultSchema>>,
  ToolFault
> = true;
