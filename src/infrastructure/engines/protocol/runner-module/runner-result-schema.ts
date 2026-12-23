import { z } from "zod";

import { UNRESOLVED_REFERENCE_FORM } from "../../../../domain/runner/remedy-form.ts";
import {
  type CheckCaseVerdict,
  PROJECTION_WRITE_EFFECTS,
  type ProjectionWrite,
  type Remedy,
} from "../../../../domain/runner/runner-result-types.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { checkAddressSchema } from "./check-address-schema.ts";
import { runnerFailureSchema, runnerFailuresSchema } from "./runner-failure-schema.ts";
import type { DeepReadonly, Equal } from "./type-equality.ts";

export const nativeExceptionKindSchema = z.enum([
  "ignore",
  "config-override",
  "suppression-entry",
  "inline-disable",
  "inline-rule-config",
  "command-line-option",
]);

const FORM_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const repoPathsSchema = z.tuple([repoPathSchema], repoPathSchema).readonly();

const configDiagnosticSchema = z
  .strictObject({
    code: z.int(),
    message: z
      .strictObject({
        kind: z.literal("parser-text"),
        parser: z.literal("typescript"),
        text: z.string(),
      })
      .readonly(),
  })
  .readonly();

const unresolvedReferenceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("reference-missing"), reference: z.string().min(1) }).readonly(),
  z
    .strictObject({
      kind: z.literal("reference-ambiguous"),
      reference: repoPathSchema,
      matches: repoPathsSchema,
    })
    .readonly(),
  z.strictObject({ kind: z.literal("reference-cycle"), chain: repoPathsSchema }).readonly(),
  z
    .strictObject({
      kind: z.literal("config-diagnostic"),
      diagnostics: z.tuple([configDiagnosticSchema], configDiagnosticSchema).readonly(),
    })
    .readonly(),
]);

export const remedySchema = z
  .object({
    form: z
      .string()
      .regex(FORM_NAME)
      .refine((form) => form !== UNRESOLVED_REFERENCE_FORM)
      .optional(),
    unresolved: unresolvedReferenceSchema.optional(),
  })
  .transform((wire, context): Remedy => {
    if (wire.unresolved === undefined && wire.form !== undefined) {
      return { form: wire.form };
    }
    if (wire.unresolved !== undefined && wire.form === undefined) {
      return { unresolved: wire.unresolved };
    }
    context.addIssue({ code: "custom", path: ["form"], input: wire.form });
    return z.NEVER;
  });

export const checkCaseVerdictSchema = z
  .object({
    check: checkAddressSchema,
    caseName: z.string(),
    flaggedLines: z.array(z.number().int().min(1)).readonly(),
  })
  .readonly();

export const isCheckCaseVerdictSchemaEqual: Equal<
  DeepReadonly<z.output<typeof checkCaseVerdictSchema>>,
  CheckCaseVerdict
> = true;

export const projectionWriteSchema = z
  .object({
    path: repoPathSchema,
    effect: z.enum(PROJECTION_WRITE_EFFECTS),
  })
  .readonly();

export const isProjectionWriteSchemaEqual: Equal<
  DeepReadonly<z.output<typeof projectionWriteSchema>>,
  ProjectionWrite
> = true;

export const runnerResultSchema = <Value extends z.ZodType>(request: { readonly value: Value }) =>
  z.union([
    z.object({ outcome: z.literal("ok"), value: request.value }).readonly(),
    z.object({ outcome: z.literal("failed"), error: runnerFailureSchema }).readonly(),
  ]);

export const createRunnerCallResultSchema = <Value extends z.ZodType>(request: {
  readonly value: Value;
}) =>
  z.discriminatedUnion("outcome", [
    z.object({ outcome: z.literal("ok"), value: request.value }).readonly(),
    z.object({ outcome: z.literal("failed"), error: runnerFailuresSchema }).readonly(),
  ]);
