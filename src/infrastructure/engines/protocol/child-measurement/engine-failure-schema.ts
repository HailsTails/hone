import { z } from "zod";

import type { EngineFailure } from "../../../../domain/runner/engine-failure.ts";
import { engineIdSchema } from "../../../hone-config-file/identifiers.ts";
import { runnerFailuresSchema } from "../runner-module/runner-failure-schema.ts";
import { runnerModuleFaultSchema } from "../runner-module/runner-module-fault-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

export const engineFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("engine-missing"), engine: engineIdSchema }).readonly(),
  z
    .strictObject({ kind: z.literal("check-missing"), address: z.string(), engine: engineIdSchema })
    .readonly(),
  z
    .strictObject({
      kind: z.literal("engine-invalid"),
      engine: engineIdSchema,
      fault: runnerModuleFaultSchema,
    })
    .readonly(),
  z
    .strictObject({
      kind: z.literal("engine-failed"),
      engine: engineIdSchema,
      failures: runnerFailuresSchema,
    })
    .readonly(),
]);

export const isEngineFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof engineFailureSchema>>,
  EngineFailure
> = true;
