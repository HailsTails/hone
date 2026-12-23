import { z } from "zod";

import type { GitFailure } from "../../../../domain/repository/git-failure.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

const nodeTextSchema = z.strictObject({
  kind: z.literal("parser-text"),
  parser: z.literal("node"),
  text: z.string(),
});

const outputFields = { stdout: z.string(), stderr: z.string() };

const executionFailureSchema = z.discriminatedUnion("kind", [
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

export const gitFailureSchema = z.strictObject({
  kind: z.literal("git-failed"),
  command: z.string(),
  fault: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("parser-text"),
      parser: z.literal("git"),
      text: z.string(),
    }),
    z.strictObject({ kind: z.literal("run-failed"), failure: executionFailureSchema }),
    z.strictObject({ kind: z.literal("path-not-a-repo-path"), path: z.string() }),
    z.strictObject({ kind: z.literal("commit-name-incomplete") }),
    z.strictObject({ kind: z.literal("rename-listing-incomplete") }),
    z.strictObject({ kind: z.literal("shallow-answer-unknown"), answer: z.string() }),
    z.strictObject({ kind: z.literal("commit-name-refused"), text: z.string() }),
    z.strictObject({ kind: z.literal("history-listing-incomplete") }),
    z.strictObject({ kind: z.literal("change-before-commit") }),
  ]),
});

export const isGitFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof gitFailureSchema>>,
  GitFailure
> = true;
