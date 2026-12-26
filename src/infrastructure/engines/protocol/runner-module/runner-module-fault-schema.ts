import { z } from "zod";

import type { RunnerModuleFault } from "../../../../domain/runner/runner-module-fault.ts";
import { fieldRefusedSchema } from "../child-measurement/field-refused-schema.ts";
import type { DeepReadonly, Equal } from "./type-equality.ts";

export const runnerModuleFaultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("module-unloadable"), path: z.string(), detail: z.string() }),
  z.strictObject({
    kind: z.literal("module-refused"),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
]);

export const isRunnerModuleFaultSchemaEqual: Equal<
  DeepReadonly<z.output<typeof runnerModuleFaultSchema>>,
  RunnerModuleFault
> = true;
