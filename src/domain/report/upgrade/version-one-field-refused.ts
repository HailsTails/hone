import type { FieldRefusal, FieldRefused, TextForm } from "../../json-values/field-refused.ts";
import type { VersionOneTextForm } from "../../rule-set/upgrade/version-one-identifiers.ts";

export type VersionOneRefusal =
  | { readonly kind: "value-repeated"; readonly first: number }
  | { readonly kind: "differs-from-folder"; readonly folder: string }
  | { readonly kind: "clause-undeclared"; readonly discipline: string }
  | {
      readonly kind: "case-edition-undeclared";
      readonly edition: string;
      readonly sourceCase: string;
    };

export type VersionOneFieldRefusal =
  | FieldRefusal<TextForm | VersionOneTextForm>
  | VersionOneRefusal;

export type VersionOneFieldRefused = FieldRefused<VersionOneFieldRefusal>;
