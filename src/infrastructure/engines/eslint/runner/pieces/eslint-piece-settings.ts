import { z } from "zod";

import type { Result } from "../../../../../domain/result.ts";
import {
  type EslintPieceSettings,
  eslintPieceSettingsSchema,
} from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";

export const createEslintPieceSettings = (request: {
  readonly settings: unknown;
}): Result<EslintPieceSettings, string> => {
  const parsed = eslintPieceSettingsSchema.safeParse(request.settings);
  return parsed.success
    ? { outcome: "ok", value: parsed.data }
    : { outcome: "failed", error: z.prettifyError(parsed.error) };
};
