type FieldTypes = readonly ["string", "array", "object"];

export type FieldType = FieldTypes[number];

export const FIELD_TYPES: FieldTypes = ["string", "array", "object"];

export type FieldRefusal =
  | { readonly kind: "missing" }
  | { readonly kind: "wrong-type"; readonly type: FieldType }
  | { readonly kind: "text-too-short"; readonly minimum: number }
  | { readonly kind: "list-too-short"; readonly minimum: number }
  | { readonly kind: "value-not-allowed"; readonly allowed: readonly (string | number)[] }
  | { readonly kind: "not-a-catalogue-name" }
  | { readonly kind: "not-a-check-address" }
  | { readonly kind: "fits-no-form" }
  | { readonly kind: "key-not-allowed" };

type FieldPath = readonly (string | number)[];

export type FieldRefused = {
  readonly kind: "field-refused";
  readonly path: FieldPath;
  readonly refusal: FieldRefusal;
};

export const createRefusedKeys = (request: {
  readonly path: FieldPath;
  readonly keys: readonly string[];
}): readonly FieldRefused[] =>
  request.keys.map((key) => ({
    kind: "field-refused",
    path: [...request.path, key],
    refusal: { kind: "key-not-allowed" },
  }));
