import type { FieldRefused } from "../report/field-refused.ts";

export type LayersFault =
  | { readonly kind: "layer-named-twice"; readonly layer: string }
  | { readonly kind: "layer-folder-listed-twice"; readonly folder: string }
  | { readonly kind: "later-layer-reached"; readonly layer: string; readonly reached: string }
  | { readonly kind: "layer-reached-twice"; readonly layer: string; readonly reached: string };

export type ContextsFault =
  | { readonly kind: "context-named-twice"; readonly context: string }
  | { readonly kind: "context-folder-listed-twice"; readonly folder: string }
  | { readonly kind: "later-context-reached"; readonly context: string; readonly reached: string }
  | { readonly kind: "context-reached-twice"; readonly context: string; readonly reached: string };

export type ConventionsFault =
  | FieldRefused
  | LayersFault
  | ContextsFault
  | { readonly kind: "suffix-in-two-roles"; readonly suffix: string }
  | { readonly kind: "folder-in-two-roles"; readonly folder: string };

export type SettingsFault =
  | ConventionsFault
  | { readonly kind: "settings-unknown"; readonly settings: readonly string[] };
