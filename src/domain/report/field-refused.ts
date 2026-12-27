import type { JsonKind } from "../settings/json-values/json-kind.ts";

type FieldTypes = readonly ["string", "array", "object", "number", "integer", "function"];

export type FieldType = FieldTypes[number];

export const FIELD_TYPES: FieldTypes = [
  "string",
  "array",
  "object",
  "number",
  "integer",
  "function",
];

type TextForms = readonly [
  "catalogue-name",
  "check-address",
  "repo-path",
  "recorded-reach",
  "package-name",
  "outside-party",
  "recorded-text",
  "repo-path-without-wildcards",
  "listed-address",
  "rule-set-name",
  "edition",
  "commit",
  "absolute-path",
  "rule-set-location",
  "check-state",
  "generated-folder",
  "generated-wildcards",
  "generated-ending",
  "layer-name",
  "test-file-suffix",
  "folder-name",
  "piece-module",
  "oxlint-rule-id",
];

export type TextForm = TextForms[number];

export const TEXT_FORMS: TextForms = [
  "catalogue-name",
  "check-address",
  "repo-path",
  "recorded-reach",
  "package-name",
  "outside-party",
  "recorded-text",
  "repo-path-without-wildcards",
  "listed-address",
  "rule-set-name",
  "edition",
  "commit",
  "absolute-path",
  "rule-set-location",
  "check-state",
  "generated-folder",
  "generated-wildcards",
  "generated-ending",
  "layer-name",
  "test-file-suffix",
  "folder-name",
  "piece-module",
  "oxlint-rule-id",
];

export type FieldRefusal<Form extends string = TextForm> =
  | { readonly kind: "missing" }
  | { readonly kind: "wrong-type"; readonly type: FieldType }
  | { readonly kind: "text-too-short"; readonly minimum: number }
  | { readonly kind: "list-too-short"; readonly minimum: number }
  | { readonly kind: "list-too-long"; readonly maximum: number }
  | { readonly kind: "number-too-small"; readonly minimum: number }
  | { readonly kind: "value-not-allowed"; readonly allowed: readonly (string | number)[] }
  | { readonly kind: "text-misformed"; readonly form: Form }
  | { readonly kind: "fits-no-form" }
  | { readonly kind: "key-not-allowed" }
  | { readonly kind: "key-renamed"; readonly to: string }
  | { readonly kind: "entry-out-of-order"; readonly previous: string }
  | { readonly kind: "kind-unlike-default"; readonly expected: JsonKind }
  | { readonly kind: "default-not-a-choice" }
  | { readonly kind: "setting-reserved-for-editions" }
  | { readonly kind: "setting-held-by-implementation" }
  | { readonly kind: "left-out-when-types-read" };

export type FieldPath = readonly (string | number)[];

export type FieldRefused<Refusal = FieldRefusal> = {
  readonly kind: "field-refused";
  readonly path: FieldPath;
  readonly refusal: Refusal;
};

export const createRefusedKeys = (request: {
  readonly path: FieldPath;
  readonly keys: readonly string[];
}): readonly FieldRefused<FieldRefusal<never>>[] =>
  request.keys.map((key) => ({
    kind: "field-refused",
    path: [...request.path, key],
    refusal: { kind: "key-not-allowed" },
  }));
