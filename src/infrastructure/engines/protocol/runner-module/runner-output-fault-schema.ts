import { z } from "zod";

import type { RunnerOutputFault } from "../../../../domain/runner/runner-output-fault.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { fieldRefusedSchema } from "../child-measurement/field-refused-schema.ts";
import {
  eslintTextSchema,
  unconvertedTextSchema,
} from "../child-measurement/passed-on-text-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "./type-equality.ts";

export const runnerOutputFaultSchema = z.discriminatedUnion("kind", [
  unconvertedTextSchema,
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
