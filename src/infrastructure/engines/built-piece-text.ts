import { PIECE_MODULE_KEYS } from "./piece-modules.ts";

export type BuiltModuleMapping = (request: { readonly path: string }) => string;

const INDENT_SPACES = 2;

const isRecord = (candidate: unknown): candidate is Readonly<Record<string, unknown>> =>
  typeof candidate === "object" && candidate !== null && !Array.isArray(candidate);

const mapSettingsToBuilt = (request: {
  readonly settings: unknown;
  readonly mapModuleToBuilt: BuiltModuleMapping;
}): unknown =>
  isRecord(request.settings)
    ? Object.fromEntries(
        Object.entries(request.settings).map(([key, setting]) => [
          key,
          PIECE_MODULE_KEYS.has(key) && typeof setting === "string"
            ? request.mapModuleToBuilt({ path: setting })
            : setting,
        ]),
      )
    : request.settings;

const mapPieceToBuilt = (request: {
  readonly document: unknown;
  readonly mapModuleToBuilt: BuiltModuleMapping;
}): unknown =>
  isRecord(request.document)
    ? Object.fromEntries(
        Object.entries(request.document).map(([key, field]) => [
          key,
          key === "settings"
            ? mapSettingsToBuilt({ settings: field, mapModuleToBuilt: request.mapModuleToBuilt })
            : field,
        ]),
      )
    : request.document;

export const mapPieceToBuiltText = (request: {
  readonly document: unknown;
  readonly mapModuleToBuilt: BuiltModuleMapping;
}): string => `${JSON.stringify(mapPieceToBuilt(request), null, INDENT_SPACES)}\n`;
