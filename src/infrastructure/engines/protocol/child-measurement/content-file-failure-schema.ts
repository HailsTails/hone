import { z } from "zod";

import type {
  ContentFileFailure,
  FileReadFailure,
} from "../../../../domain/content-files/content-file-failure.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { malformedDetailSchema } from "./malformed-detail-schema.ts";

export const fileReadFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("file-unreadable"), path: z.string(), detail: z.string() }),
  z.strictObject({
    kind: z.literal("file-malformed"),
    path: z.string(),
    detail: malformedDetailSchema,
  }),
  z.strictObject({ kind: z.literal("unsupported-version"), path: z.string(), found: z.unknown() }),
  z.strictObject({ kind: z.literal("item-facts-in-page"), path: z.string() }),
]);

export const contentFileFailureSchema = z.discriminatedUnion("kind", [
  ...fileReadFailureSchema.options,
  z.strictObject({ kind: z.literal("file-unwritable"), path: z.string(), detail: z.string() }),
  z.strictObject({ kind: z.literal("symptom-catalogue-absent"), path: z.string() }),
]);

export const isFileReadFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof fileReadFailureSchema>>,
  FileReadFailure
> = true;

export const isContentFileFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof contentFileFailureSchema>>,
  ContentFileFailure
> = true;
