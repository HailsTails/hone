import type { ParserText } from "./parser-text.ts";

export type UnreadableDetail =
  | ParserText<"node">
  | { readonly kind: "path-not-absolute" }
  | { readonly kind: "symptom-catalogue-missing" };
