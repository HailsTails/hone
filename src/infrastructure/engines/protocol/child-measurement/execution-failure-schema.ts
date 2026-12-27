import { z } from "zod";

import type { ExecutionFailure } from "../../../../domain/process/execution-failure.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { nodeTextSchema } from "./passed-on-text-schema.ts";

const outputFields = { stdout: z.string(), stderr: z.string() };

export const executionFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("policy-invalid"),
    parserText: z.strictObject({
      kind: z.literal("parser-text"),
      parser: z.enum(["zod", "node"]),
      text: z.string(),
    }),
  }),
  z.strictObject({ ...outputFields, kind: z.literal("launch-failed"), parserText: nodeTextSchema }),
  z.strictObject({ ...outputFields, kind: z.literal("timed-out") }),
  z.strictObject({ ...outputFields, kind: z.literal("output-limit-exceeded") }),
  z.strictObject({ ...outputFields, kind: z.literal("terminated"), signal: z.string() }),
  z.strictObject({ ...outputFields, kind: z.literal("exit-unreported") }),
  z.strictObject({ ...outputFields, kind: z.literal("reply-unread") }),
  z.strictObject({ ...outputFields, kind: z.literal("host-failed"), parserText: nodeTextSchema }),
]);

export const isExecutionFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof executionFailureSchema>>,
  ExecutionFailure
> = true;
