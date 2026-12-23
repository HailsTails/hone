import { z } from "zod";

import {
  OUTDATED_FORMS,
  type RunLoadFailure,
  type SharedLoadFailure,
} from "../../../../domain/report/run-load-failure.ts";
import type {
  MissingProjection,
  RunProjectionProblem,
} from "../../../../domain/report/run-report.ts";
import { engineIdSchema, ruleSetIdentitySchema } from "../../../hone-config-file/identifiers.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { createChecksSliceProblemSchema } from "../checks/checks-runner-module-schema.ts";
import { engineFailureSchema } from "../runner-module/engine-failure-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";
import { argumentProblemSchema } from "./argument-problem-schema.ts";
import { baseRefusalSchema } from "./base-refusal-schema.ts";
import { checkChoiceRefusalSchema } from "./check-choice-refusal-schema.ts";
import { gitFailureSchema } from "./git-failure-schema.ts";
import { installRootCauseSchema } from "./install-root-cause-schema.ts";
import { malformedDetailSchema } from "./malformed-detail-schema.ts";
import { measurementFaultSchema } from "./measurement-fault-schema.ts";
import { recordsFailureSchema } from "./records-failure-schema.ts";
import { ruleSetLayoutFailureSchema, ruleSetsFailureSchema } from "./rule-sets-failure-schema.ts";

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

const gitFailedDetailSchema = z.discriminatedUnion("kind", [
  gitFailureSchema,
  z.strictObject({ kind: z.literal("pushed-refs-unreadable") }),
  z.strictObject({ kind: z.literal("pushed-ref-not-checked-out"), ref: z.string() }),
  z.strictObject({ kind: z.literal("tracked-file-assumed-unchanged"), file: z.string() }),
  z.strictObject({ kind: z.literal("tracked-file-skipped"), file: z.string() }),
  z.strictObject({ kind: z.literal("tracked-files-changed") }),
  z.strictObject({ kind: z.literal("tracked-name-unheld"), name: z.string() }),
]);

const catalogueFileFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("file-unreadable"), path: z.string(), detail: z.string() }),
  z.strictObject({
    kind: z.literal("file-malformed"),
    path: z.string(),
    detail: malformedDetailSchema,
  }),
  z.strictObject({ kind: z.literal("unsupported-version"), path: z.string(), found: z.unknown() }),
  z.strictObject({ kind: z.literal("item-facts-in-page"), path: z.string() }),
]);

const catalogueReadFailureSchema = z.discriminatedUnion("kind", [
  ...catalogueFileFailureSchema.options,
  ...ruleSetLayoutFailureSchema.options,
]);

const sharedLoadFailureSchema = z.discriminatedUnion("kind", [
  ...catalogueFileFailureSchema.options,
  ...measurementFaultSchema.options,
  z.strictObject({ kind: z.literal("arguments-invalid"), problem: argumentProblemSchema }),
  z.strictObject({
    kind: z.literal("install-root-unresolvable"),
    url: z.string(),
    cause: installRootCauseSchema,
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
  z.strictObject({ context: z.literal("rule-sets"), failure: ruleSetsFailureSchema }),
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
