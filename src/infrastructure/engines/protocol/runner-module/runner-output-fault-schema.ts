import { z } from "zod";

import { OBSERVED_PAIRS } from "../../../../domain/runner/check-observations.ts";
import type { RunnerOutputFault } from "../../../../domain/runner/runner-output-fault.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { fieldRefusedSchema } from "../child-measurement/field-refused-schema.ts";
import { eslintTextSchema } from "../child-measurement/passed-on-text-schema.ts";
import { checkAddressSchema } from "./check-address-schema.ts";
import { runnerModuleFaultSchema } from "./runner-module-fault-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "./type-equality.ts";

export const runnerOutputFaultSchema = z.discriminatedUnion("kind", [
  ...runnerModuleFaultSchema.options,
  z.strictObject({ kind: z.literal("call-threw"), detail: z.string() }),
  z.strictObject({
    kind: z.literal("output-refused"),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("case-without-one-verdict"),
    check: checkAddressSchema,
    caseName: z.string(),
  }),
  z.strictObject({
    kind: z.literal("verdict-on-unknown-case"),
    check: checkAddressSchema,
    caseName: z.string(),
  }),
  z.strictObject({
    kind: z.literal("pair-not-requested"),
    observed: z.enum(OBSERVED_PAIRS),
    check: checkAddressSchema,
    file: repoPathSchema,
  }),
  z.strictObject({ kind: z.literal("exception-not-requested"), check: checkAddressSchema }),
  z.strictObject({ kind: z.literal("options-off-not-requested"), check: checkAddressSchema }),
  z.strictObject({
    kind: z.literal("file-config-refused"),
    file: repoPathSchema,
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("case-unlinted"),
    caseName: z.string(),
    messages: z.array(eslintTextSchema).readonly(),
  }),
]);

export const isRunnerOutputFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof runnerOutputFaultSchema>>,
  RunnerOutputFault
> = true;
