import type { FieldRefused } from "../json-values/field-refused.ts";

export type PageFault = { readonly kind: "title-missing" } | { readonly kind: "fence-unclosed" };

export type FactsBlockFault =
  | { readonly kind: "facts-block-missing" }
  | { readonly kind: "text-above-facts" };

export type ItemFault =
  | PageFault
  | FactsBlockFault
  | { readonly kind: "outside-item-folders" }
  | { readonly kind: "item-name-malformed"; readonly name: string }
  | { readonly kind: "record-kind-unknown"; readonly name: string }
  | { readonly kind: "symptom-folder-malformed"; readonly folder: string }
  | { readonly kind: "recipe-folder-malformed"; readonly folder: string }
  | { readonly kind: "page-missing"; readonly page: string }
  | { readonly kind: "facts-file-missing"; readonly facts: string }
  | { readonly kind: "facts-in-both-files"; readonly facts: string }
  | { readonly kind: "facts-refused"; readonly fields: readonly FieldRefused[] }
  | { readonly kind: "check-unheld"; readonly check: string }
  | { readonly kind: "recipe-unheld"; readonly recipe: string; readonly example: string }
  | { readonly kind: "example-held-twice"; readonly example: string }
  | { readonly kind: "example-page-differs"; readonly example: string; readonly page: string }
  | {
      readonly kind: "example-heading-differs";
      readonly example: string;
      readonly heading: string;
    };
