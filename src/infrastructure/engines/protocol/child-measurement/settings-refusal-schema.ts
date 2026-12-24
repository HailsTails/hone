import { z } from "zod";

import type { SettingsFileFailure } from "../../../../domain/settings/settings-file-failure.ts";
import type { SettingsRefusal } from "../../../../domain/settings/settings-refusal.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { checkChoiceRefusalSchema } from "./check-choice-refusal-schema.ts";

const settingsFileFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("reserved-rule-set-name"), name: z.string() }),
  z.strictObject({
    kind: z.literal("rule-set-name-collision"),
    name: z.string(),
    other: z.string(),
  }),
  z.strictObject({
    kind: z.literal("upgrade-needed"),
    path: z.string(),
    outdated: z.enum(["version-one-file", "layers-object-form"]),
  }),
  z.strictObject({ kind: z.literal("config-absent"), repo: z.string() }),
  z.strictObject({ kind: z.literal("settings-in-both-versions"), repo: z.string() }),
]);

export const settingsRefusalSchema = z.discriminatedUnion("kind", [
  ...checkChoiceRefusalSchema.options,
  z.strictObject({ kind: z.literal("landing-revision-required") }),
  ...settingsFileFailureSchema.options,
]);

export const isSettingsFileFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof settingsFileFailureSchema>>,
  SettingsFileFailure
> = true;

export const isSettingsRefusalSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof settingsRefusalSchema>>,
  SettingsRefusal
> = true;
