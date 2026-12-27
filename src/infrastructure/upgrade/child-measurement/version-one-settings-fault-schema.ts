import { z } from "zod";

import { CHECK_SETTINGS_LISTINGS } from "../../../domain/settings/check-choices.ts";
import type { VersionOneSettingsFault } from "../../../domain/settings/upgrade/selection/version-one-settings-fault.ts";
import { declaredSettingRefusalSchema } from "../../engines/protocol/child-measurement/check-setting-refusal-schema.ts";
import { fieldRefusedSchema } from "../../engines/protocol/child-measurement/field-refused-schema.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { clauseAddressObjectSchema } from "../discipline-exceptions-folder/clause-address.ts";

export const versionOneSettingsFaultSchema = z.discriminatedUnion("kind", [
  fieldRefusedSchema,
  z.strictObject({
    kind: z.literal("clause-setting-refused"),
    clause: clauseAddressObjectSchema,
    refusal: declaredSettingRefusalSchema,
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
