import type { FieldRefused } from "../json-values/field-refused.ts";

export type PieceDeclarationFault =
  | {
      readonly kind: "piece-declaration-refused";
      readonly check: string;
      readonly fields: readonly FieldRefused[];
    }
  | { readonly kind: "implementation-missing" }
  | { readonly kind: "implementation-held-elsewhere" }
  | { readonly kind: "team-module-shared" };
