import type { FieldRefused } from "../../../domain/json-values/field-refused.ts";
import type { LayersObjectForm } from "../../../domain/records/upgrade/layers-mapping.ts";
import type { Result } from "../../../domain/result.ts";
import type { DeclaredLayer, EarlierFormKey } from "../../../domain/settings/conventions.ts";
import type { SettingsFile, SettingsFileFault } from "../../../domain/settings/settings-file.ts";

type ProjectionKinds = readonly ["mjs", "ts"];

export type ProjectionKind = ProjectionKinds[number];

export const PROJECTION_KINDS: ProjectionKinds = ["mjs", "ts"];

export type VersionTwoSettingsFile = SettingsFile & {
  readonly eslintProjectionKind: ProjectionKind;
  readonly target: string | undefined;
};

type VersionTwoOnlySetting =
  | "forfeitureOverrides"
  | "conventions"
  | "eslintProjectionKind"
  | "target";

export type StatedSetting =
  | "version"
  | Exclude<keyof VersionTwoSettingsFile, VersionTwoOnlySetting>;

export type LayersObjectFormReading =
  | { readonly kind: "not-object-form" }
  | { readonly kind: "malformed"; readonly fields: readonly FieldRefused[] }
  | { readonly kind: "object-form"; readonly layers: LayersObjectForm };

export type EarlierFormsRewrite = {
  readonly document: unknown;
  readonly rewritten: readonly EarlierFormKey[];
};

export type SettingsFileFormat = {
  readonly fileOf: (request: {
    readonly document: unknown;
  }) => Result<VersionTwoSettingsFile, SettingsFileFault>;
  readonly mapSettingsToDocument: (request: {
    readonly settings: VersionTwoSettingsFile;
    readonly stated: readonly StatedSetting[];
  }) => unknown;
  readonly mapDocumentToText: (request: {
    readonly document: unknown;
    readonly layoutText: string;
  }) => string;
  readonly readLayersObjectForm: (request: {
    readonly document: unknown;
  }) => LayersObjectFormReading;
  readonly mapLayersToDocument: (request: {
    readonly document: unknown;
    readonly layers: readonly DeclaredLayer[];
  }) => unknown;
  readonly mapEarlierFormsToDocument: (request: {
    readonly document: unknown;
  }) => EarlierFormsRewrite;
};
