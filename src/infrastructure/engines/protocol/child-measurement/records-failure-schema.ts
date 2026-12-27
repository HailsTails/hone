import { z } from "zod";

import type { HoneRecordsFailure } from "../../../../domain/records/hone-records/hone-records-failure.ts";
import { ruleSetNameSchema } from "../../../hone-config-file/identifiers.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { fieldRefusedSchema } from "./field-refused-schema.ts";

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
]);

const recordsRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("not-a-records-file"), file: repoPathSchema }),
  z.strictObject({
    kind: z.literal("unknown-rule-set"),
    file: repoPathSchema,
    ruleSet: ruleSetNameSchema,
    settingsFile: repoPathSchema,
  }),
  z.strictObject({
    kind: z.literal("document-refused"),
    file: repoPathSchema,
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("place-unread"),
    file: repoPathSchema,
    index: z.number(),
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
