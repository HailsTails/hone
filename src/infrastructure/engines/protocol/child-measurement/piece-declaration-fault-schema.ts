import { z } from "zod";

import type { PieceDeclarationFault } from "../../../../domain/rule-set/piece-declaration-fault.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { fieldRefusedSchema } from "./field-refused-schema.ts";

export const pieceDeclarationFaultSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("piece-declaration-refused"),
    check: z.string(),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({ kind: z.literal("implementation-missing") }),
  z.strictObject({ kind: z.literal("implementation-held-elsewhere") }),
  z.strictObject({ kind: z.literal("team-module-shared") }),
]);

export const isPieceDeclarationFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof pieceDeclarationFaultSchema>>,
  PieceDeclarationFault
> = true;
