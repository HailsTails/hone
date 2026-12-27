import type { ParserText } from "../report/parser-text.ts";

export type TsconfigRefusal =
  | { readonly kind: "tsconfig-unparsed" }
  | ParserText<"typescript">
  | ParserText<"oxlint">;
