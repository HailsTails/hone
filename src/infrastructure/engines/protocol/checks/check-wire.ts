import { z } from "zod";

import { isCheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";
import { SPECIFICS } from "../../../../domain/language-layer/specifics.ts";
import { CONVENTION_KEYS } from "../../../../domain/settings/conventions.ts";
import { editionSchema } from "../../../content-files/edition.ts";
import { anchorKindSchema } from "../../../content-files/rule-sets/rule-set-reader.ts";
import { engineIdSchema, ruleSetIdentitySchema } from "../../../hone-config-file/identifiers.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { checkScopeSchema } from "../../named-piece.ts";
import { anchorSchema } from "../runner-module/anchor-schema.ts";
import { reportedSpecificsSchema } from "../runner-module/reported-specifics-schema.ts";
import { remedySchema } from "../runner-module/runner-result-schema.ts";
import { snippetSchema } from "../runner-module/snippet.ts";

export const checkAddressSchema = z
  .string()
  .refine(isCheckAddressText, { error: "expected a symptom and check address" });

export const checkBindingSchema = z
  .strictObject({
    address: checkAddressSchema,
    ruleSet: ruleSetIdentitySchema,
    engine: engineIdSchema,
    anchor: anchorKindSchema,
    pieceRoot: z.string().min(1),
    settings: z.json(),
    forms: z.record(z.string(), checkAddressSchema).optional(),
    conventions: z.array(z.enum(CONVENTION_KEYS)).optional(),
    scope: checkScopeSchema.optional(),
    checkSettings: z.record(z.string(), z.json()),
    edition: editionSchema,
    findingSpecificsFrom: z.partialRecord(z.enum(SPECIFICS), editionSchema).optional(),
  })
  .readonly();

const measurement = { check: checkAddressSchema, file: repoPathSchema };

export const checkMeasurementSchema = z.strictObject(measurement).readonly();

const checkHitWith = <Shape extends z.ZodRawShape>(identity: Shape) =>
  z
    .strictObject({
      ...measurement,
      ...identity,
      anchor: anchorSchema,
      snippet: snippetSchema,
      remedy: remedySchema.exactOptional(),
      specifics: reportedSpecificsSchema.exactOptional(),
    })
    .readonly();

export const checkHitSchema = checkHitWith({});

const boundIdentity = { ruleSet: ruleSetIdentitySchema };
export const boundCheckMeasurementSchema = z
  .strictObject({ ...measurement, ...boundIdentity })
  .readonly();

export const boundCheckHitSchema = checkHitWith(boundIdentity);

const scriptOptionCauseSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("weakens-run") }),
  z.strictObject({
    kind: z.literal("after-another-command"),
    command: z.string(),
    invocation: z.string(),
  }),
  z.strictObject({ kind: z.literal("wrapped"), command: z.string(), wrapper: z.string() }),
  z.strictObject({ kind: z.literal("unreadable"), command: z.string() }),
  z.strictObject({
    kind: z.literal("unreadable-form"),
    command: z.string(),
    form: z.enum(["here-document", "command-substitution"]),
  }),
]);

const inline = { line: z.number().int().min(1), text: z.string() };

const createCheckExceptionSchema = <Shape extends z.ZodRawShape>(identity: Shape) =>
  z
    .discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("ignore"), ...measurement, ...identity }),
      z.strictObject({ kind: z.literal("config-override"), ...measurement, ...identity }),
      z.strictObject({
        kind: z.literal("suppression-entry"),
        ...measurement,
        ...identity,
        location: repoPathSchema,
      }),
      z.strictObject({
        kind: z.literal("inline-disable"),
        ...measurement,
        ...identity,
        ...inline,
        reach: z.enum(["one-check", "every-selected-check"]),
        extent: z.enum(["lines", "to-end-of-file"]).default("to-end-of-file"),
      }),
      z.strictObject({
        kind: z.literal("inline-rule-config"),
        ...measurement,
        ...identity,
        ...inline,
      }),
      z.strictObject({
        kind: z.literal("command-line-option"),
        ...identity,
        check: checkAddressSchema,
        location: repoPathSchema,
        script: z.string(),
        option: z.string(),
        cause: scriptOptionCauseSchema,
      }),
    ])
    .readonly();

export const checkNativeExceptionSchema = createCheckExceptionSchema({});

export const boundCheckExceptionSchema = createCheckExceptionSchema(boundIdentity);
