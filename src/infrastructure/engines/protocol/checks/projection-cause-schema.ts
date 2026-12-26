import { z } from "zod";

import type {
  NotIncludedCause,
  UnconfiguredCause,
} from "../../../../domain/runner/projection-cause.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import type { DeepReadonly, Equal } from "../runner-module/type-equality.ts";

export const notIncludedCauseSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("eslint-file-outside-projection") }),
  z.strictObject({ kind: z.literal("eslint-rule-unconfigured"), ruleId: z.string() }),
  z.strictObject({
    kind: z.literal("eslint-recorded-rule-on"),
    recordedFile: repoPathSchema,
    ruleId: z.string(),
  }),
  z.strictObject({
    kind: z.literal("eslint-recorded-rule-unconfigured"),
    recordedFile: repoPathSchema,
    ruleId: z.string(),
  }),
  z.strictObject({ kind: z.literal("oxlint-projection-not-extended") }),
  z.strictObject({
    kind: z.literal("oxlint-override-after-projection"),
    config: repoPathSchema,
    rules: z.array(z.string()).readonly(),
    files: z.array(z.string()).readonly(),
  }),
]);

export const unconfiguredCauseSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("eslint-config-absent") }),
  z.strictObject({ kind: z.literal("oxlint-config-untracked") }),
]);

export const isNotIncludedCauseSchemaEqual: Equal<
  DeepReadonly<z.output<typeof notIncludedCauseSchema>>,
  NotIncludedCause
> = true;

export const isUnconfiguredCauseSchemaEqual: Equal<
  DeepReadonly<z.output<typeof unconfiguredCauseSchema>>,
  UnconfiguredCause
> = true;
