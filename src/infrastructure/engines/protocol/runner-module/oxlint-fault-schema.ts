import { z } from "zod";

import type { OxlintFault } from "../../../../domain/runner/oxlint-fault.ts";
import { OXLINT_OUTPUTS } from "../../../../domain/runner/runner-result-types.ts";
import { executionFailureSchema } from "../child-measurement/execution-failure-schema.ts";
import { fieldRefusedSchema } from "../child-measurement/field-refused-schema.ts";
import { oxlintTextSchema } from "../child-measurement/passed-on-text-schema.ts";
import { temporaryDirectoryFailureSchema } from "../child-measurement/temporary-directory-failure-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "./type-equality.ts";

const outputSchema = z.enum(OXLINT_OUTPUTS);

export const oxlintRunFailedSchema = z.strictObject({
  kind: z.literal("oxlint-run-failed"),
  failure: executionFailureSchema,
});

export const oxlintSilentExitSchema = z.strictObject({
  kind: z.literal("oxlint-silent-exit"),
  status: z.number(),
});

export const oxlintFaultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("oxlint-config-not-tracked"), file: z.string() }),
  z.strictObject({ kind: z.literal("oxlint-configs-share-folder"), folder: z.string() }),
  z.strictObject({ kind: z.literal("oxlint-scope-outside-repository"), path: z.string() }),
  oxlintRunFailedSchema,
  oxlintSilentExitSchema,
  z.strictObject({ kind: z.literal("oxlint-output-empty"), output: outputSchema }),
  z.strictObject({
    kind: z.literal("oxlint-output-refused"),
    output: outputSchema,
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("oxlint-message-unplaced"),
    file: z.string(),
    message: oxlintTextSchema,
  }),
  z.strictObject({ kind: z.literal("oxlint-directive-unknown"), file: z.string() }),
  z.strictObject({
    kind: z.literal("oxlint-disable-unrequested"),
    files: z.array(z.string()).readonly(),
  }),
  z.strictObject({ kind: z.literal("oxlint-finding-unrequested") }),
  z.strictObject({ kind: z.literal("oxlint-request-unmeasured") }),
  z.strictObject({ kind: z.literal("oxlint-listed-files-unlinted") }),
  z.strictObject({ kind: z.literal("oxlint-selected-rules-unmeasured") }),
  z.strictObject({ kind: z.literal("oxlint-typed-rules-unmeasured") }),
  z.strictObject({ kind: z.literal("oxlint-tsconfigs-unread"), detail: z.string() }),
  z.strictObject({
    kind: z.literal("oxlint-workspace-file-unwritten"),
    path: z.string(),
    detail: z.string(),
  }),
  z.strictObject({
    kind: z.literal("oxlint-workspace-folder-uncreated"),
    path: z.string(),
    detail: z.string(),
  }),
  z.strictObject({
    kind: z.literal("temporary-directory-failed"),
    failure: temporaryDirectoryFailureSchema,
  }),
]);

export const isOxlintFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof oxlintFaultSchema>>,
  OxlintFault
> = true;
