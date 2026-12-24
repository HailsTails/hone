import { z } from "zod";

import type { Result } from "../../../../../domain/result.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import {
  type EslintPieceSettings,
  eslintPieceSettingsSchema,
} from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import { mapEditionToSetting } from "../../../protocol/plugin-settings/rule-options.ts";

const mapEditionToReuses = (request: {
  readonly settings: EslintPieceSettings;
  readonly edition: Edition;
}): EslintPieceSettings => {
  const { settings, edition } = request;
  if (settings.reuses === undefined) return settings;
  const reuses = mapEditionToSetting({ byEdition: settings.reusesByEdition, edition });
  return reuses === undefined ? settings : { ...settings, reuses };
};

export const createEslintPieceSettings = (request: {
  readonly settings: unknown;
  readonly edition: Edition;
}): Result<EslintPieceSettings, string> => {
  const parsed = eslintPieceSettingsSchema.safeParse(request.settings);
  return parsed.success
    ? {
        outcome: "ok",
        value: mapEditionToReuses({ settings: parsed.data, edition: request.edition }),
      }
    : { outcome: "failed", error: z.prettifyError(parsed.error) };
};
