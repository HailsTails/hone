import { z } from "zod";

import type { HoneRecordsFailure } from "../../../../domain/records/hone-records-failure.ts";
import { ruleSetNameSchema } from "../../../hone-config-file/identifiers.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

const recordsFolderFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("records-folder-unreadable"),
    folder: repoPathSchema,
    detail: z.string(),
  }),
  z.strictObject({
    kind: z.literal("records-file-unreadable"),
    file: repoPathSchema,
    detail: z.string(),
  }),
  z.strictObject({
    kind: z.literal("records-file-not-json"),
    file: repoPathSchema,
    detail: z.string(),
  }),
  z.strictObject({ kind: z.literal("not-a-records-file"), file: repoPathSchema }),
  z.strictObject({
    kind: z.literal("not-a-records-name"),
    folder: repoPathSchema,
    name: z.string(),
  }),
  z.strictObject({ kind: z.literal("git-failed"), command: z.string(), detail: z.string() }),
]);

const recordsRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("not-a-records-file"), file: repoPathSchema }),
  z.strictObject({
    kind: z.literal("unknown-rule-set"),
    file: repoPathSchema,
    ruleSet: ruleSetNameSchema,
  }),
  z.strictObject({
    kind: z.literal("document-refused"),
    file: repoPathSchema,
    issues: z
      .array(
        z.strictObject({
          path: z.array(z.union([z.string(), z.number()])).readonly(),
          message: z.string(),
        }),
      )
      .readonly(),
  }),
]);

export const recordsFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("records-folder"), failure: recordsFolderFailureSchema }),
  z.strictObject({
    kind: z.literal("records-documents"),
    refusals: z.array(recordsRefusalSchema).readonly(),
  }),
]);

export const isRecordsFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof recordsFailureSchema>>,
  HoneRecordsFailure
> = true;
