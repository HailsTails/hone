import { z } from "zod";

import type { ProjectionFailure } from "../../../../domain/report/projection-failure.ts";
import type {
  MissingProjection,
  RunProjectionProblem,
} from "../../../../domain/report/run-report.ts";
import { engineIdSchema } from "../../../hone-config-file/identifiers.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { createChecksSliceProblemSchema } from "../checks/checks-runner-module-schema.ts";
import type { DeepReadonlyKeepingTuples, Equal } from "../runner-module/type-equality.ts";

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

export const projectionFailureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("file-unremovable"), file: repoPathSchema, detail: z.string() }),
  z.strictObject({
    kind: z.literal("projection-stale"),
    problem: projectionProblemSchema,
    projectCommand: z.string(),
  }),
]);

export const isProjectionProblemSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof projectionProblemSchema>>,
  RunProjectionProblem | MissingProjection
> = true;

export const isProjectionFailureSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof projectionFailureSchema>>,
  ProjectionFailure
> = true;
