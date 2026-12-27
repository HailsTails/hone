import type { FieldRefused } from "../json-values/field-refused.ts";

export type LayersFault =
  | { readonly kind: "layer-named-twice"; readonly layer: string }
  | { readonly kind: "layer-folder-listed-twice"; readonly folder: string }
  | { readonly kind: "later-layer-reached"; readonly layer: string; readonly reached: string }
  | { readonly kind: "layer-reached-twice"; readonly layer: string; readonly reached: string };

export type CasingFault =
  | { readonly kind: "casing-folder-listed-twice"; readonly folder: string }
  | { readonly kind: "casing-unchosen"; readonly folders: readonly string[] };

export type TestFilesFault =
  | { readonly kind: "test-files-folder-listed-twice"; readonly folder: string }
  | { readonly kind: "suffix-in-two-roles"; readonly suffix: string }
  | { readonly kind: "folder-in-two-roles"; readonly folder: string };

export type ConventionsFault = FieldRefused | LayersFault | CasingFault | TestFilesFault;

export type SettingsFault =
  | ConventionsFault
  | { readonly kind: "settings-unknown"; readonly settings: readonly string[] };
