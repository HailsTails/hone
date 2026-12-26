import { z } from "zod";

import type { CatalogueFailure } from "../../../../domain/language-layer/catalogue-failure.ts";
import type { CatalogueReadFailure } from "../../../../domain/report/load-failure.ts";
import { ruleSetIdentitySchema } from "../../../hone-config-file/identifiers.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { malformedDetailSchema } from "./malformed-detail-schema.ts";
import { ruleSetLayoutFailureSchema } from "./rule-sets-failure-schema.ts";

export const catalogueFileFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("file-unreadable"), path: z.string(), detail: z.string() }),
  z.strictObject({
    kind: z.literal("file-malformed"),
    path: z.string(),
    detail: malformedDetailSchema,
  }),
  z.strictObject({ kind: z.literal("unsupported-version"), path: z.string(), found: z.unknown() }),
  z.strictObject({ kind: z.literal("item-facts-in-page"), path: z.string() }),
]);

const catalogueReadFailureSchema = z.discriminatedUnion("kind", [
  ...catalogueFileFailureSchema.options,
  ...ruleSetLayoutFailureSchema.options,
]);

export const catalogueFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("catalogue-not-read"),
    path: z.string(),
    reason: z.discriminatedUnion("reason", [
      z.strictObject({ reason: z.literal("absent") }),
      z.strictObject({ reason: z.literal("unreadable"), failure: catalogueReadFailureSchema }),
    ]),
  }),
  z.strictObject({
    kind: z.literal("symptom-unheld"),
    symptom: z.strictObject({ ruleSet: ruleSetIdentitySchema, name: z.string() }),
  }),
]);

export const isCatalogueReadFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof catalogueReadFailureSchema>>,
  CatalogueReadFailure
> = true;

export const isCatalogueFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof catalogueFailureSchema>>,
  CatalogueFailure
> = true;
