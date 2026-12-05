import { z } from "zod";

import type { BaseRefusal } from "../../../../domain/repository/base-refusal.ts";
import { commitSchema } from "../../../git/commit.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

export const baseRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("target-unreadable"), target: z.string() }),
  z.strictObject({ kind: z.literal("target-without-merge-base"), target: z.string() }),
  z.strictObject({
    kind: z.literal("target-git-failed"),
    target: z.string(),
    gitMessage: z.string(),
  }),
  z.strictObject({ kind: z.literal("default-branch-unreadable"), remote: z.string() }),
  z.strictObject({ kind: z.literal("default-branch-without-merge-base"), remote: z.string() }),
  z.strictObject({
    kind: z.literal("default-branch-git-failed"),
    remote: z.string(),
    gitMessage: z.string(),
  }),
  z.strictObject({ kind: z.literal("landing-outside-history"), revision: commitSchema }),
  z.strictObject({ kind: z.literal("base-required") }),
  z.strictObject({ kind: z.literal("revision-without-merge-base"), revision: z.string() }),
]);

export const isBaseRefusalSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof baseRefusalSchema>>,
  BaseRefusal
> = true;
