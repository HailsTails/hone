import { z } from "zod";

import type { BaseRefusal } from "../../../../domain/repository/base-refusal.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

export const baseRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("target-unreadable"), target: z.string() }),
  z.strictObject({ kind: z.literal("target-without-merge-base"), target: z.string() }),
  z.strictObject({ kind: z.literal("landing-outside-history"), revision: z.string() }),
]);

export const isBaseRefusalSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof baseRefusalSchema>>,
  BaseRefusal
> = true;
