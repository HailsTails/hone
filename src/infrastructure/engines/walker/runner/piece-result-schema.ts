import { z } from "zod";

import type { PieceFailure } from "../../../../domain/runner/piece-failure-types.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { diskTextFaultSchema } from "../../protocol/runner-module/runner-failure-schema.ts";
import {
  settingKindUndeclaredSchema,
  settingKindUnknownSchema,
  settingUndeclaredSchema,
} from "../../protocol/runner-module/setting-read-failure-schema.ts";
import type { DeepReadonly, Equal } from "../../protocol/runner-module/type-equality.ts";
import { mapPieceFailureToRunnerFailure } from "./walker-piece-failure.ts";

const pieceFailureSchema = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("piece-invalid"), pieceRoot: z.string(), detail: z.string() })
    .readonly(),
  settingUndeclaredSchema,
  settingKindUndeclaredSchema,
  settingKindUnknownSchema,
  z
    .object({
      kind: z.literal("file-unreadable"),
      file: repoPathSchema,
      detail: diskTextFaultSchema,
    })
    .readonly(),
  z
    .object({ kind: z.literal("file-unparseable"), file: repoPathSchema, detail: z.string() })
    .readonly(),
]);

export const isPieceFailureSchemaEqual: Equal<
  DeepReadonly<z.output<typeof pieceFailureSchema>>,
  PieceFailure
> = true;

export const createPieceResultSchema = <Value extends z.ZodType>(request: {
  readonly value: Value;
}) =>
  z.union([
    z.object({ outcome: z.literal("ok"), value: request.value }).readonly(),
    z
      .object({
        outcome: z.literal("failed"),
        error: pieceFailureSchema.transform(mapPieceFailureToRunnerFailure),
      })
      .readonly(),
  ]);
