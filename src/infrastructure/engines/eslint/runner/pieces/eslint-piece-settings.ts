import type { Result } from "../../../../../domain/result.ts";
import type { PieceSettingsRefused } from "../../../../../domain/runner/piece-fault.ts";
import { readDocumentFields } from "../../../../content-files/document-fields.ts";
import {
  type EslintPieceSettings,
  eslintPieceSettingsSchema,
} from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";

export const createEslintPieceSettings = (request: {
  readonly settings: unknown;
}): Result<EslintPieceSettings, PieceSettingsRefused> => {
  const read = readDocumentFields({
    schema: eslintPieceSettingsSchema,
    document: request.settings,
  });
  return read.outcome === "ok"
    ? read
    : { outcome: "failed", error: { kind: "settings-refused", fields: read.error } };
};
