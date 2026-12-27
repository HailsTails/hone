import { z } from "zod";

import { EXCEPTION_KINDS } from "../../../domain/records/upgrade/discipline-exceptions/exception-entry.ts";
import type { VersionOneMalformedDetail } from "../../../domain/report/upgrade/version-one-malformed-detail.ts";
import { fieldRefusedSchema } from "../../engines/protocol/child-measurement/field-refused-schema.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { clauseAddressObjectSchema } from "../discipline-exceptions-folder/clause-address.ts";
import { versionOneSettingsFaultSchema } from "./version-one-settings-fault-schema.ts";

const versionOneNamesFaultSchema = z.discriminatedUnion("kind", [
  fieldRefusedSchema,
  z.strictObject({ kind: z.literal("clause-address-malformed"), clause: z.string() }),
  z.strictObject({
    kind: z.literal("check-address-malformed"),
    clause: clauseAddressObjectSchema,
    check: z.string(),
  }),
  z.strictObject({ kind: z.literal("check-named-twice"), check: z.string() }),
  z.strictObject({ kind: z.literal("clause-listed-twice"), clause: clauseAddressObjectSchema }),
  z.strictObject({ kind: z.literal("check-without-anchor"), clause: clauseAddressObjectSchema }),
  z.strictObject({ kind: z.literal("anchor-without-check"), clause: clauseAddressObjectSchema }),
  z.strictObject({
    kind: z.literal("clause-of-another-rule-set"),
    clause: clauseAddressObjectSchema,
  }),
]);

const exceptionsFileFaultSchema = z.discriminatedUnion("kind", [
  fieldRefusedSchema,
  z.strictObject({
    kind: z.literal("record-misplaced"),
    index: z.number(),
    record: z.enum(EXCEPTION_KINDS),
    clause: z.string(),
    belongsIn: z.string(),
  }),
  z.strictObject({
    kind: z.literal("outside-record-folders"),
    exceptionsFolder: z.string(),
    recordFolders: z.array(z.string()).readonly(),
    extension: z.string(),
  }),
]);

export const versionOneMalformedDetailSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("version-one-settings"),
    faults: z.array(versionOneSettingsFaultSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("exceptions-file"),
    faults: z.array(exceptionsFileFaultSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("version-one-names"),
    faults: z.array(versionOneNamesFaultSchema).readonly(),
  }),
]);

export const isVersionOneMalformedDetailSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof versionOneMalformedDetailSchema>>,
  VersionOneMalformedDetail
> = true;
