import { z } from "zod";

import { RECORD_KIND_NAMES } from "../../../../domain/language-layer/authored-item-types.ts";
import { CATALOGUE_LISTINGS } from "../../../../domain/language-layer/catalogue-fault.ts";
import { SPECIFICS } from "../../../../domain/language-layer/specifics.ts";
import { EXCEPTION_KINDS } from "../../../../domain/records/upgrade/discipline-exceptions/exception-entry.ts";
import type { MalformedDetail } from "../../../../domain/report/malformed-detail.ts";
import { clauseAddressObjectSchema } from "../../../upgrade/discipline-exceptions-folder/clause-address.ts";
import { checkAddressSchema } from "../runner-module/check-address-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { checkExamplesFaultSchema } from "./check-examples-fault-schema.ts";
import {
  checkSettingRefusedSchema,
  settingDeclarationRefusedSchema,
} from "./check-setting-refusal-schema.ts";
import { fieldRefusedSchema } from "./field-refused-schema.ts";
import { jsonTextSchema, unconvertedTextSchema } from "./passed-on-text-schema.ts";
import { pieceDeclarationFaultSchema } from "./piece-declaration-fault-schema.ts";
import { layersFaultSchema } from "./source-case-fault-schema.ts";
import { versionOneSettingsFaultSchema } from "./version-one-settings-fault-schema.ts";

const itemFaultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("title-missing") }),
  z.strictObject({ kind: z.literal("fence-unclosed") }),
  z.strictObject({ kind: z.literal("facts-block-missing") }),
  z.strictObject({ kind: z.literal("text-above-facts") }),
  z.strictObject({ kind: z.literal("outside-item-folders") }),
  z.strictObject({ kind: z.literal("item-name-malformed"), name: z.string() }),
  z.strictObject({ kind: z.literal("record-kind-unknown"), name: z.string() }),
  z.strictObject({ kind: z.literal("symptom-folder-malformed"), folder: z.string() }),
  z.strictObject({ kind: z.literal("recipe-folder-malformed"), folder: z.string() }),
  z.strictObject({ kind: z.literal("page-missing"), page: z.string() }),
  z.strictObject({ kind: z.literal("facts-file-missing"), facts: z.string() }),
  z.strictObject({ kind: z.literal("facts-in-both-files"), facts: z.string() }),
  z.strictObject({
    kind: z.literal("facts-refused"),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
  z.strictObject({ kind: z.literal("check-unheld"), check: z.string() }),
  z.strictObject({ kind: z.literal("recipe-unheld"), recipe: z.string(), example: z.string() }),
  z.strictObject({ kind: z.literal("example-held-twice"), example: z.string() }),
  z.strictObject({
    kind: z.literal("example-page-differs"),
    example: z.string(),
    page: z.string(),
  }),
  z.strictObject({
    kind: z.literal("example-heading-differs"),
    example: z.string(),
    heading: z.string(),
  }),
]);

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

const caseMisnamedSchema = z.strictObject({
  kind: z.literal("case-misnamed"),
  name: z.string(),
  title: z.string(),
  titled: z.string(),
});

const pointUnowedSchema = z.strictObject({
  kind: z.literal("point-unowed"),
  symptom: z.string(),
  case: z.string(),
  point: z.string(),
});

const catalogueFaultSchema = z.discriminatedUnion("kind", [
  caseMisnamedSchema,
  pointUnowedSchema,
  z.strictObject({
    kind: z.literal("name-listed-twice"),
    listing: z.enum(CATALOGUE_LISTINGS),
    name: z.string(),
  }),
  z.strictObject({ kind: z.literal("clause-listed-twice"), clause: clauseAddressObjectSchema }),
  z.strictObject({
    kind: z.literal("clause-checked-twice"),
    symptom: z.string(),
    clause: clauseAddressObjectSchema,
  }),
  z.strictObject({ kind: z.literal("form-declared-twice"), form: z.string() }),
  z.strictObject({ kind: z.literal("fix-declared-twice"), fix: z.string() }),
  z.strictObject({
    kind: z.literal("form-listed-twice"),
    clause: clauseAddressObjectSchema,
    form: z.string(),
  }),
  z.strictObject({
    kind: z.literal("example-listed-twice"),
    recipe: z.string(),
    example: z.string(),
  }),
  z.strictObject({
    kind: z.literal("case-indicated-twice"),
    symptom: z.string(),
    case: z.string(),
  }),
  z.strictObject({
    kind: z.literal("situation-indicated-twice"),
    symptom: z.string(),
    case: z.string(),
    situation: z.string(),
  }),
  z.strictObject({ kind: z.literal("divergent-bindings"), symptom: z.string() }),
  z.strictObject({
    kind: z.literal("binding-not-reported"),
    symptom: z.string(),
    specific: z.enum(SPECIFICS),
  }),
  z.strictObject({
    kind: z.literal("check-unheld"),
    recipe: z.string(),
    example: z.string(),
    check: checkAddressSchema,
  }),
  z.strictObject({
    kind: z.literal("example-not-indicated"),
    recipe: z.string(),
    example: z.string(),
    check: checkAddressSchema,
    symptom: z.string(),
    serves: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("recipe-not-indicated"),
    symptom: z.string(),
    recipe: z.string(),
    serves: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("name-unheld"),
    listing: z.enum(CATALOGUE_LISTINGS),
    name: z.string(),
  }),
  z.strictObject({ kind: z.literal("clause-unheld"), clause: clauseAddressObjectSchema }),
  z.strictObject({
    kind: z.literal("record-kind-missing"),
    recordKind: z.enum(RECORD_KIND_NAMES),
  }),
  z.strictObject({
    kind: z.literal("check-out-of-sight"),
    check: checkAddressSchema,
    clause: clauseAddressObjectSchema,
    symptom: z.string(),
  }),
  z.strictObject({
    kind: z.literal("form-without-a-fix"),
    check: checkAddressSchema,
    form: z.string(),
  }),
  z.strictObject({
    kind: z.literal("fix-for-an-undeclared-form"),
    check: checkAddressSchema,
    form: z.string(),
  }),
  z.strictObject({
    kind: z.literal("sighting-unchecked"),
    clause: clauseAddressObjectSchema,
    symptom: z.string(),
  }),
]);

const versionTwoNamesFaultSchema = z.discriminatedUnion("kind", [
  fieldRefusedSchema,
  caseMisnamedSchema,
  pointUnowedSchema,
  z.strictObject({ kind: z.literal("clause-key-malformed"), clause: z.string() }),
  z.strictObject({ kind: z.literal("check-named-twice"), check: checkAddressSchema }),
]);

const settingsFaultSchema = z.discriminatedUnion("kind", [
  fieldRefusedSchema,
  ...layersFaultSchema.options,
  z.strictObject({ kind: z.literal("suffix-in-two-roles"), suffix: z.string() }),
  z.strictObject({ kind: z.literal("folder-in-two-roles"), folder: z.string() }),
  z.strictObject({
    kind: z.literal("settings-unknown"),
    settings: z.array(z.string()).readonly(),
  }),
]);

export const malformedDetailSchema = z.discriminatedUnion("kind", [
  ...pieceDeclarationFaultSchema.options,
  jsonTextSchema,
  unconvertedTextSchema,
  checkSettingRefusedSchema,
  settingDeclarationRefusedSchema,
  z.strictObject({
    kind: z.literal("checks-unrun"),
    checks: z.array(checkAddressSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("form-check-unregistered"),
    form: z.string(),
    check: z.string(),
  }),
  z.strictObject({
    kind: z.literal("examples-shared-without-form"),
    check: z.string(),
    owner: z.string(),
  }),
  z.strictObject({
    kind: z.literal("check-examples"),
    faults: z.array(checkExamplesFaultSchema).readonly(),
  }),
  z.strictObject({ kind: z.literal("item"), fault: itemFaultSchema }),
  z.strictObject({
    kind: z.literal("catalogue"),
    faults: z.array(catalogueFaultSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("version-two-names"),
    faults: z.array(versionTwoNamesFaultSchema).readonly(),
  }),
  z.strictObject({
    kind: z.literal("settings-file"),
    faults: z.array(settingsFaultSchema).readonly(),
  }),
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
  z.strictObject({
    kind: z.literal("fields-refused"),
    fields: z.array(fieldRefusedSchema).readonly(),
  }),
]);

export const isMalformedDetailSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof malformedDetailSchema>>,
  MalformedDetail
> = true;
