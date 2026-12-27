import type { ExceptionKind } from "./exception-entry.ts";

export type ImportedKind = Exclude<ExceptionKind, "clause-wide-carve-out">;

export type ImportRefusal =
  | { readonly kind: "edited" }
  | {
      readonly kind: "source-not-listing";
      readonly source: string;
      readonly file: string;
      readonly listing: string;
    };
