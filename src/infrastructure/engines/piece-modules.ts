import { z } from "zod";

import type { ParserText } from "../../domain/report/parser-text.ts";
import type { Result } from "../../domain/result.ts";
import { mapZodErrorToText } from "../content-files/zod-text.ts";
import { namedPieceImplementationSchema, namedPieceModuleScopeSchema } from "./named-piece.ts";

const pieceModuleSettingsSchema = z.looseObject({
  module: z.string().optional(),
  pluginModule: z.string().optional(),
});

const pieceModulesSchema = z.looseObject({
  version: z.literal(2),
  implementation: namedPieceImplementationSchema.optional(),
  moduleScope: namedPieceModuleScopeSchema,
  settings: pieceModuleSettingsSchema.optional(),
});

export type PieceModuleSettings = z.output<typeof pieceModuleSettingsSchema>;

export type PieceModules = z.output<typeof pieceModulesSchema>;

export const PIECE_MODULE_KEYS: ReadonlySet<string> = new Set(
  pieceModuleSettingsSchema.keyof().options,
);

export const readPieceModules = (request: {
  readonly document: unknown;
}): Result<PieceModules, ParserText<"zod">> => {
  const parsed = pieceModulesSchema.safeParse(request.document);
  return parsed.success
    ? { outcome: "ok", value: parsed.data }
    : { outcome: "failed", error: mapZodErrorToText({ error: parsed.error }) };
};
