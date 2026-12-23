import { z } from "zod";

import type { TemporaryDirectoryFailure } from "../../../../domain/process/temporary-directory-failure.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { nodeTextSchema } from "./passed-on-text-schema.ts";

export const temporaryDirectoryFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("inside-repository") }),
  z.strictObject({ kind: z.literal("path-not-absolute"), path: z.string() }),
  z.strictObject({ kind: z.literal("unremoved"), path: z.string(), detail: z.string() }),
  z.strictObject({ kind: z.literal("use-threw"), text: z.string() }),
  nodeTextSchema,
]);

export const isTemporaryDirectoryFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof temporaryDirectoryFailureSchema>>,
  TemporaryDirectoryFailure
> = true;
