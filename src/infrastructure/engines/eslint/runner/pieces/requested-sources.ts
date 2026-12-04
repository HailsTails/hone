import { eslintPieceSettingsSchema } from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";

export const mapPieceSettingsToReusedSources = (request: {
  readonly settings: readonly unknown[];
}): readonly ReusedRuleSource[] => [
  ...new Set(
    request.settings.flatMap((settings) => {
      const parsed = eslintPieceSettingsSchema.safeParse(settings);
      return parsed.success && parsed.data.reuses !== undefined ? [parsed.data.reuses] : [];
    }),
  ),
];
