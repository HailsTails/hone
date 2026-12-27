import { z } from "zod";

import type { GitFailure } from "../../../../domain/repository/git-failure.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

export const gitFailureSchema = z.strictObject({
  kind: z.literal("git-failed"),
  command: z.string(),
  fault: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("parser-text"),
      parser: z.literal("git"),
      text: z.string(),
    }),
    z.strictObject({ kind: z.literal("unconverted"), text: z.string() }),
    z.strictObject({ kind: z.literal("ended-by-signal"), signal: z.string() }),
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
