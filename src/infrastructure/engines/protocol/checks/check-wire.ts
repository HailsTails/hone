import { z } from "zod";

import {
  CHECK_INLINE_REACHES,
  DIRECTIVE_EXTENTS,
} from "../../../../domain/runner/check-observations.ts";
import { UNREADABLE_SCRIPT_FORMS } from "../../../../domain/runner/runner-result-types.ts";
import { ruleSetIdentitySchema } from "../../../hone-config-file/identifiers.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { anchorSchema } from "../runner-module/anchor-schema.ts";
import { checkAddressSchema } from "../runner-module/check-address-schema.ts";
import { reportedSpecificsSchema } from "../runner-module/reported-specifics-schema.ts";
import { remedySchema } from "../runner-module/runner-result-schema.ts";
import { snippetSchema } from "../runner-module/snippet.ts";

const measurement = { check: checkAddressSchema, file: repoPathSchema };

export const checkMeasurementSchema = z.strictObject(measurement).readonly();

const pieceHit = z.strictObject({
  check: checkAddressSchema,
  anchor: anchorSchema,
  snippet: snippetSchema,
  remedy: remedySchema.optional(),
  specifics: reportedSpecificsSchema.optional(),
  alsoWrittenIn: z
    .object({
      files: z.tuple([repoPathSchema], repoPathSchema).readonly(),
      more: z.number().int().nonnegative(),
    })
    .readonly()
    .optional(),
});

const decodeHit = <Hit extends z.output<typeof pieceHit>>({
  remedy,
  specifics,
  alsoWrittenIn,
  ...hit
}: Hit) => ({
  ...hit,
  ...(remedy === undefined ? {} : { remedy }),
  ...(specifics === undefined ? {} : { specifics }),
  ...(alsoWrittenIn === undefined ? {} : { alsoWrittenIn }),
});

const checkHit = pieceHit.extend({ file: repoPathSchema });
export const pieceHitSchema = pieceHit.transform(decodeHit).readonly();
export const checkHitSchema = checkHit.transform(decodeHit).readonly();

const boundIdentity = { ruleSet: ruleSetIdentitySchema };
export const boundCheckMeasurementSchema = z
  .strictObject({ ...measurement, ...boundIdentity })
  .readonly();

export const boundCheckHitSchema = checkHit.extend(boundIdentity).transform(decodeHit).readonly();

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
    form: z.enum(UNREADABLE_SCRIPT_FORMS),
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
        reach: z.enum(CHECK_INLINE_REACHES),
        extent: z.enum(DIRECTIVE_EXTENTS).default("to-end-of-file"),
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
