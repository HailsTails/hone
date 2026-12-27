import { z } from "zod";

import { CHECK_SETTINGS_LISTINGS } from "../../../../domain/settings/check-choices.ts";
import { JSON_KINDS } from "../../../../domain/settings/json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../../../../domain/settings/json-values/json-value.ts";
import type { VersionOneSettingsFault } from "../../../../domain/settings/selection/version-one-settings-fault.ts";
import { clauseAddressObjectSchema } from "../../../discipline-exceptions-folder/clause-address.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { fieldRefusedSchema } from "./field-refused-schema.ts";

const readonlyJsonSchema: z.ZodType<ReadonlyJsonValue, ReadonlyJsonValue> = z.json();

export const versionOneSettingsFaultSchema = z.discriminatedUnion("kind", [
  fieldRefusedSchema,
  z.strictObject({
    kind: z.literal("clause-takes-no-settings"),
    clause: clauseAddressObjectSchema,
  }),
  z.strictObject({
    kind: z.literal("setting-not-taken"),
    clause: clauseAddressObjectSchema,
    setting: z.string(),
    taken: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("setting-of-another-kind"),
    clause: clauseAddressObjectSchema,
    setting: z.string(),
    expected: z.enum(JSON_KINDS),
  }),
  z.strictObject({
    kind: z.literal("setting-not-a-choice"),
    clause: clauseAddressObjectSchema,
    setting: z.string(),
    choices: z.array(readonlyJsonSchema).readonly(),
  }),
  z.strictObject({ kind: z.literal("waived-clauses-removed") }),
  z.strictObject({
    kind: z.literal("assessment-unknown"),
    concern: z.string(),
    taken: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("settings-of-unrun-clause"),
    clause: clauseAddressObjectSchema,
    listing: z.enum(CHECK_SETTINGS_LISTINGS),
  }),
  z.strictObject({
    kind: z.literal("clause-settings-given-twice"),
    clause: clauseAddressObjectSchema,
  }),
]);

export const isVersionOneSettingsFaultSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof versionOneSettingsFaultSchema>>,
  VersionOneSettingsFault
> = true;
