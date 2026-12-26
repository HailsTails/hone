import { z } from "zod";

import type {
  NamedEngineProjection,
  NamedEngineRun,
} from "../../../../application/ports/engine/engine-run.ts";
import type {
  CheckHit,
  CheckMeasurement,
  CheckNativeException,
} from "../../../../domain/runner/check-observations.ts";
import {
  type ChecksSliceProblem,
  COMMANDS_AFTERWARDS,
  type FilesWithoutTypes,
  type MisnamedRuleId,
  type ProjectedFile,
} from "../../../../domain/runner/checks-run-report.ts";
import { STALE_PROJECTION_STATES } from "../../../../domain/runner/runner-result-types.ts";
import { ruleSetIdentitySchema } from "../../../hone-config-file/identifiers.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { checkAddressSchema } from "../runner-module/check-address-schema.ts";
import { runnerFailuresSchema } from "../runner-module/runner-failure-schema.ts";
import { runnerCallSchema } from "../runner-module/runner-module-schema.ts";
import { nativeExceptionKindSchema } from "../runner-module/runner-result-schema.ts";
import type {
  DeepReadonly,
  DeepReadonlyKeepingTuples,
  Equal,
} from "../runner-module/type-equality.ts";
import {
  boundCheckExceptionSchema,
  boundCheckHitSchema,
  boundCheckMeasurementSchema,
  checkHitSchema,
  checkMeasurementSchema,
  checkNativeExceptionSchema,
} from "./check-wire.ts";
import type { ChecksRunProjection } from "./checks-runner-types.ts";

const unprojectedFolderSchema = z
  .object({
    folder: repoPathSchema,
    selectionFolder: repoPathSchema,
  })
  .readonly();

export const namedChecksRunnerModuleSchema = z.object({
  projectedKinds: z.array(nativeExceptionKindSchema),
  fileScope: z.enum(["tracked", "typescript"]),
  run: runnerCallSchema,
  conform: runnerCallSchema,
  project: runnerCallSchema,
});

export type RunnerFileScope = z.output<typeof namedChecksRunnerModuleSchema>["fileScope"];

const misnamedDirectiveShape = {
  ruleId: z.string().min(1),
  file: repoPathSchema,
  line: z.number().int().min(1),
  text: z.string(),
};

export const misnamedRuleIdSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("names-no-check"), ...misnamedDirectiveShape }).readonly(),
  z
    .strictObject({
      kind: z.literal("version-1-id"),
      ...misnamedDirectiveShape,
      replacedBy: z.tuple([z.string().min(1)], z.string().min(1)).readonly(),
    })
    .readonly(),
]);

const engineInstructionsSchema = z
  .strictObject({
    kind: z.literal("engine-instructions"),
    detail: z.string().min(1),
  })
  .readonly();

const configurationInstructionsSchema = z
  .strictObject({
    kind: z.literal("engine-instructions"),
    detail: z.string().min(1),
    afterwards: z.enum(COMMANDS_AFTERWARDS),
  })
  .readonly();

export const createChecksSliceProblemSchema = <Shape extends z.ZodRawShape>(scope: Shape) =>
  z.discriminatedUnion("state", [
    z
      .strictObject({ ...scope, file: repoPathSchema, state: z.enum(STALE_PROJECTION_STATES) })
      .readonly(),
    z
      .strictObject({
        ...scope,
        file: repoPathSchema,
        state: z.literal("not-included"),
        recovery: engineInstructionsSchema,
      })
      .readonly(),
    z
      .strictObject({
        ...scope,
        file: repoPathSchema,
        state: z.literal("unconfigured"),
        recovery: configurationInstructionsSchema,
      })
      .readonly(),
  ]);

export const checksSliceProblemSchema = createChecksSliceProblemSchema({});

const strictnessOptionSchema = z.enum(["strictNullChecks", "noUncheckedIndexedAccess"]);

const createFilesWithoutTypesSchema = <Shape extends z.ZodRawShape>(identity: Shape) =>
  z.discriminatedUnion("reason", [
    z.strictObject({ reason: z.literal("no-tsconfig"), file: repoPathSchema }).readonly(),
    z
      .strictObject({
        reason: z.literal("options-off"),
        check: checkAddressSchema,
        ...identity,
        tsconfig: repoPathSchema,
        options: z.tuple([strictnessOptionSchema], strictnessOptionSchema).readonly(),
        files: z.number().int().min(1),
      })
      .readonly(),
    z
      .strictObject({
        reason: z.literal("tsconfig-invalid"),
        tsconfig: repoPathSchema,
        detail: z.string().min(1),
        files: z.number().int().min(1),
      })
      .readonly(),
    z
      .strictObject({
        reason: z.literal("program-failed"),
        detail: z.string().min(1),
        files: z.number().int().min(1),
      })
      .readonly(),
  ]);

const filesWithoutTypesSchema = createFilesWithoutTypesSchema({});

const boundFilesWithoutTypesSchema = createFilesWithoutTypesSchema({
  ruleSet: ruleSetIdentitySchema,
});

const checksReportSchema = z.strictObject({
  slices: z
    .array(
      z.union([
        checksSliceProblemSchema,
        z.strictObject({ state: z.literal("left-over"), file: repoPathSchema }).readonly(),
      ]),
    )
    .readonly(),
  unprojectedFolders: z.array(unprojectedFolderSchema).readonly(),
  misnamedRuleIds: z.array(misnamedRuleIdSchema).readonly(),
  measured: z.array(checkMeasurementSchema).readonly(),
});

const reportWithProjection = <Shape extends z.ZodRawShape>(observations: Shape) => {
  const report = checksReportSchema.extend(observations);
  return z.discriminatedUnion("projection", [
    report.extend({ projection: z.literal("none") }).readonly(),
    report
      .extend({
        projection: z.literal("current"),
        projectionFile: repoPathSchema.optional(),
      })
      .readonly(),
    report
      .extend({
        projection: z.enum(STALE_PROJECTION_STATES),
        projectionFile: repoPathSchema,
      })
      .readonly(),
    report
      .extend({
        projection: z.literal("not-included"),
        projectionFile: repoPathSchema,
        recovery: engineInstructionsSchema,
      })
      .readonly(),
  ]);
};

const boundReport = reportWithProjection({
  hits: z.array(boundCheckHitSchema).readonly(),
  measured: z.array(boundCheckMeasurementSchema).readonly(),
  nativeExceptions: z.array(boundCheckExceptionSchema).readonly(),
  withoutTypes: z.array(boundFilesWithoutTypesSchema).readonly().optional(),
});

const namedReport = reportWithProjection({
  hits: z.array(checkHitSchema).readonly(),
  nativeExceptions: z.array(checkNativeExceptionSchema).readonly(),
  withoutTypes: z.array(filesWithoutTypesSchema).readonly().optional(),
  inapplicable: z.array(checkMeasurementSchema).readonly(),
});

const decodeCurrentProjection = <
  Report extends { readonly projectionFile?: z.output<typeof repoPathSchema> | undefined },
>({
  projectionFile,
  ...current
}: Report) => ({
  ...current,
  ...(projectionFile === undefined ? {} : { projectionFile }),
});

export const boundChecksRunReportSchema = boundReport
  .transform((report) =>
    report.projection === "current" ? decodeCurrentProjection(report) : report,
  )
  .transform(({ withoutTypes, ...report }) => ({
    ...report,
    ...(withoutTypes === undefined ? {} : { withoutTypes }),
  }))
  .readonly();

export const namedChecksRunReportSchema = namedReport
  .transform((report) =>
    report.projection === "current" ? decodeCurrentProjection(report) : report,
  )
  .transform(({ withoutTypes, ...report }) => ({
    ...report,
    ...(withoutTypes === undefined ? {} : { withoutTypes }),
  }))
  .readonly();

type ReportObservations<Hit, Exception, Measurement, Unread> = Omit<
  NamedEngineRun,
  | keyof NamedEngineProjection
  | "mechanism"
  | "coverableKinds"
  | "coverage"
  | "comparedOutputs"
  | "hits"
  | "measured"
  | "nativeExceptions"
  | "withoutTypes"
> & {
  readonly hits: readonly Hit[];
  readonly measured: readonly Measurement[];
  readonly nativeExceptions: readonly Exception[];
  readonly withoutTypes?: readonly Unread[];
};

export const decodeUnscopedChecksReport = <
  Hit extends CheckHit,
  Exception extends CheckNativeException,
  Measurement extends CheckMeasurement,
  Unread extends FilesWithoutTypes,
>(
  wire: ReportObservations<Hit, Exception, Measurement, Unread> & ChecksRunProjection,
): ReportObservations<Hit, Exception, Measurement, Unread> & NamedEngineProjection => {
  if (wire.projection !== "current") return wire;
  const { projectionFile, ...report } = wire;
  return projectionFile === undefined
    ? report
    : { ...report, projection: "current-with-file", projectionFile };
};

export const namedChecksRunResultSchema = z.discriminatedUnion("outcome", [
  z.strictObject({ outcome: z.literal("ok"), value: namedChecksRunReportSchema }).readonly(),
  z
    .strictObject({
      outcome: z.literal("failed"),
      error: runnerFailuresSchema,
    })
    .readonly(),
]);

const projectedFileSchema = z
  .strictObject({
    kind: z.literal("write"),
    file: repoPathSchema,
    text: z.string(),
  })
  .readonly();

const projectionEntrySchema = z.discriminatedUnion("kind", [
  projectedFileSchema,
  z.strictObject({ kind: z.literal("remove"), file: repoPathSchema }).readonly(),
]);

export const checksProjectResultSchema = z.union([
  z
    .object({ outcome: z.literal("ok"), value: z.array(projectionEntrySchema).readonly() })
    .readonly(),
  z
    .object({
      outcome: z.literal("failed"),
      error: runnerFailuresSchema,
    })
    .readonly(),
]);

export const isProjectedFileSchemaEqual: Equal<
  DeepReadonly<z.output<typeof projectedFileSchema>>,
  ProjectedFile
> = true;

export const isChecksSliceProblemSchemaEqual: Equal<
  DeepReadonly<z.output<typeof checksSliceProblemSchema>>,
  ChecksSliceProblem
> = true;

export const isMisnamedRuleIdSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof misnamedRuleIdSchema>>,
  MisnamedRuleId
> = true;

export const isFilesWithoutTypesSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof filesWithoutTypesSchema>>,
  FilesWithoutTypes
> = true;
