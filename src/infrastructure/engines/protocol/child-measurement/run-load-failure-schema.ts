import { z } from "zod";

import { RECORD_KIND_NAMES } from "../../../../domain/language-layer/authored-item-types.ts";
import { CATALOGUE_LISTINGS } from "../../../../domain/language-layer/catalogue-fault.ts";
import { isCheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";
import { SPECIFICS } from "../../../../domain/language-layer/specifics.ts";
import { EXCEPTION_KINDS } from "../../../../domain/records/discipline-exceptions/exception-entry.ts";
import {
  OUTDATED_FORMS,
  type RunLoadFailure,
  type SharedLoadFailure,
} from "../../../../domain/report/run-load-failure.ts";
import type {
  MissingProjection,
  RunProjectionProblem,
} from "../../../../domain/report/run-report.ts";
import { CHECK_SETTING_KINDS } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import { clauseAddressObjectSchema } from "../../../discipline-exceptions-folder/clause-address.ts";
import { engineIdSchema, ruleSetIdentitySchema } from "../../../hone-config-file/identifiers.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { createChecksSliceProblemSchema } from "../checks/checks-runner-module-schema.ts";
import { engineFailureSchema } from "../runner-module/engine-failure-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { baseRefusalSchema } from "./base-refusal-schema.ts";
import { checkChoiceRefusalSchema } from "./check-choice-refusal-schema.ts";
import { fieldRefusedSchema } from "./field-refused-schema.ts";
import { gitFailureSchema } from "./git-failure-schema.ts";
import { recordsFailureSchema } from "./records-failure-schema.ts";
import { ruleSetFaultSchema } from "./rule-set-fault-schema.ts";
import { versionOneSettingsFaultSchema } from "./version-one-settings-fault-schema.ts";

const engineSchema = z.strictObject({ name: engineIdSchema });

const projectionProblemSchema = z.union([
  z.strictObject({
    scope: z.literal("projection"),
    engine: engineSchema,
    state: z.literal("out-of-date"),
    file: repoPathSchema,
  }),
  z.strictObject({
    scope: z.literal("file"),
    engine: engineSchema,
    state: z.literal("left-over"),
    file: repoPathSchema,
  }),
  createChecksSliceProblemSchema({ scope: z.literal("slice"), engine: engineSchema }),
  z.strictObject({
    kind: z.literal("engine-not-run"),
    engine: engineSchema,
    projection: z.literal("missing"),
    file: repoPathSchema,
  }),
]);

const parserTextSchema = z.strictObject({
  kind: z.literal("parser-text"),
  parser: z.literal("json"),
  text: z.string(),
});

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

const unconvertedTextSchema = z.strictObject({ kind: z.literal("unconverted"), text: z.string() });

const checkSettingValueRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("not-a-text-list"), setting: z.string() }),
  z.strictObject({
    kind: z.literal("not-a-pattern"),
    setting: z.string(),
    entry: z.string(),
    engine: z.strictObject({
      kind: z.literal("parser-text"),
      parser: z.literal("regular-expression"),
      text: z.string(),
    }),
  }),
]);

const checkSettingDeclarationRefusalSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("kind-disagrees"),
    setting: z.string(),
    declared: z.enum(CHECK_SETTING_KINDS),
    implementation: z.enum(CHECK_SETTING_KINDS),
  }),
  z.strictObject({
    kind: z.literal("choices-on-a-list"),
    setting: z.string(),
    settingKind: z.enum(CHECK_SETTING_KINDS).exclude(["value"]),
  }),
  z.strictObject({ kind: z.literal("default-refused"), refusal: checkSettingValueRefusalSchema }),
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

const checkAddressTextSchema = z.string().refine(isCheckAddressText);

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
    check: checkAddressTextSchema,
  }),
  z.strictObject({
    kind: z.literal("example-not-indicated"),
    recipe: z.string(),
    example: z.string(),
    check: checkAddressTextSchema,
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
    check: checkAddressTextSchema,
    clause: clauseAddressObjectSchema,
    symptom: z.string(),
  }),
  z.strictObject({
    kind: z.literal("form-without-a-fix"),
    check: checkAddressTextSchema,
    form: z.string(),
  }),
  z.strictObject({
    kind: z.literal("fix-for-an-undeclared-form"),
    check: checkAddressTextSchema,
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
  z.strictObject({ kind: z.literal("check-named-twice"), check: checkAddressTextSchema }),
]);

const settingsFaultSchema = z.discriminatedUnion("kind", [
  fieldRefusedSchema,
  z.strictObject({ kind: z.literal("layer-named-twice"), layer: z.string() }),
  z.strictObject({ kind: z.literal("layer-folder-listed-twice"), folder: z.string() }),
  z.strictObject({
    kind: z.literal("later-layer-reached"),
    layer: z.string(),
    reached: z.string(),
  }),
  z.strictObject({
    kind: z.literal("layer-reached-twice"),
    layer: z.string(),
    reached: z.string(),
  }),
  z.strictObject({ kind: z.literal("suffix-in-two-roles"), suffix: z.string() }),
  z.strictObject({ kind: z.literal("folder-in-two-roles"), folder: z.string() }),
  z.strictObject({
    kind: z.literal("settings-unknown"),
    settings: z.array(z.string()).readonly(),
  }),
]);

const malformedDetailSchema = z.discriminatedUnion("kind", [
  parserTextSchema,
  unconvertedTextSchema,
  z.strictObject({
    kind: z.literal("check-setting-refused"),
    check: z.string(),
    refusal: checkSettingValueRefusalSchema,
  }),
  z.strictObject({
    kind: z.literal("setting-declaration-refused"),
    check: z.string(),
    refusal: checkSettingDeclarationRefusalSchema,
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
]);

const gitFailedDetailSchema = z.discriminatedUnion("kind", [
  gitFailureSchema,
  z.strictObject({ kind: z.literal("pushed-refs-unreadable") }),
  z.strictObject({ kind: z.literal("pushed-ref-not-checked-out"), ref: z.string() }),
  z.strictObject({ kind: z.literal("tracked-file-assumed-unchanged"), file: z.string() }),
  z.strictObject({ kind: z.literal("tracked-file-skipped"), file: z.string() }),
  z.strictObject({ kind: z.literal("tracked-files-changed") }),
  z.strictObject({ kind: z.literal("tracked-name-unheld"), name: z.string() }),
]);

const catalogueReadFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("file-unreadable"), path: z.string(), detail: z.string() }),
  z.strictObject({
    kind: z.literal("file-malformed"),
    path: z.string(),
    detail: malformedDetailSchema,
  }),
  z.strictObject({ kind: z.literal("unsupported-version"), path: z.string(), found: z.unknown() }),
  z.strictObject({
    kind: z.literal("rule-set-invalid"),
    path: z.string(),
    fault: ruleSetFaultSchema,
  }),
  z.strictObject({ kind: z.literal("rule-set-not-upgraded"), path: z.string() }),
  z.strictObject({ kind: z.literal("item-facts-in-page"), path: z.string() }),
]);

const sharedLoadFailureSchema = z.discriminatedUnion("kind", [
  ...catalogueReadFailureSchema.options,
  z.strictObject({ kind: z.literal("arguments-invalid"), detail: z.string() }),
  z.strictObject({
    kind: z.literal("install-root-unresolvable"),
    url: z.string(),
    cause: z.discriminatedUnion("kind", [
      z.strictObject({
        kind: z.literal("entry-unresolved"),
        detail: z.string(),
      }),
      z.strictObject({ kind: z.literal("root-not-absolute"), foldersAbove: z.number() }),
    ]),
  }),
  z.strictObject({ kind: z.literal("file-unwritable"), path: z.string(), detail: z.string() }),
  z.strictObject({ kind: z.literal("file-unremovable"), file: repoPathSchema, detail: z.string() }),
  z.strictObject({ kind: z.literal("reserved-rule-set-name"), name: z.string() }),
  z.strictObject({
    kind: z.literal("rule-set-name-collision"),
    name: z.string(),
    other: z.string(),
  }),
  z.strictObject({
    kind: z.literal("rule-sets-share-a-check"),
    check: z.string(),
    ruleSets: z.tuple([z.string(), z.string()]).readonly(),
  }),
  z.strictObject({ kind: z.literal("unknown-rule-set"), name: z.string() }),
  z.strictObject({
    kind: z.literal("rule-set-half-upgraded"),
    path: z.string(),
    files: z.array(z.string()).readonly(),
  }),
  z.strictObject({
    kind: z.literal("mechanism-not-allowed"),
    address: z.string(),
    mechanism: engineIdSchema,
  }),
  z.strictObject({
    kind: z.literal("piece-missing"),
    address: z.string(),
    mechanism: engineIdSchema,
  }),
  z.strictObject({ kind: z.literal("git-failed"), detail: gitFailedDetailSchema }),
  z.strictObject({ kind: z.literal("config-root-untracked"), root: repoPathSchema }),
  z.strictObject({ kind: z.literal("unexpected-error"), detail: z.string() }),
  z.strictObject({ kind: z.literal("config-absent"), repo: z.string() }),
  z.strictObject({ kind: z.literal("settings-in-both-versions"), repo: z.string() }),
  z.strictObject({
    kind: z.literal("not-ready-yet"),
    what: z.strictObject({ thing: z.literal("command"), command: z.string() }),
  }),
  z.strictObject({
    kind: z.literal("projection-stale"),
    problem: projectionProblemSchema,
    projectCommand: z.string(),
  }),
  z.strictObject({
    kind: z.literal("catalogue-not-read"),
    path: z.string(),
    reason: z.discriminatedUnion("reason", [
      z.strictObject({ reason: z.literal("absent") }),
      z.strictObject({ reason: z.literal("unreadable"), failure: catalogueReadFailureSchema }),
    ]),
  }),
  z.strictObject({
    kind: z.literal("upgrade-needed"),
    path: z.string(),
    outdated: z.enum(OUTDATED_FORMS),
  }),
  z.strictObject({
    kind: z.literal("symptom-unheld"),
    symptom: z.strictObject({ ruleSet: ruleSetIdentitySchema, name: z.string() }),
  }),
]);

const settingsRefusalSchema = z.discriminatedUnion("kind", [
  ...checkChoiceRefusalSchema.options,
  z.strictObject({ kind: z.literal("landing-revision-required") }),
]);

export const runLoadFailureSchema = z.discriminatedUnion("context", [
  z.strictObject({ context: z.literal("records"), failure: recordsFailureSchema }),
  z.strictObject({ context: z.literal("settings"), failure: settingsRefusalSchema }),
  z.strictObject({ context: z.literal("engines"), failure: engineFailureSchema }),
  z.strictObject({ context: z.literal("change"), failure: baseRefusalSchema }),
  z.strictObject({ context: z.literal("shared"), failure: sharedLoadFailureSchema }),
]);

export const isProjectionProblemSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof projectionProblemSchema>>,
  RunProjectionProblem | MissingProjection
> = true;

export const isSharedLoadFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof sharedLoadFailureSchema>>,
  SharedLoadFailure
> = true;

export const isRunLoadFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof runLoadFailureSchema>>,
  RunLoadFailure
> = true;
