import type { ParserText } from "../report/parser-text.ts";
import type { UnconvertedText } from "../report/unconverted-text.ts";

export type GitFault =
  | ParserText<"git">
  | UnconvertedText
  | { readonly kind: "ended-by-signal"; readonly signal: string }
  | { readonly kind: "path-not-a-repo-path"; readonly path: string }
  | { readonly kind: "commit-name-incomplete" }
  | { readonly kind: "rename-listing-incomplete" };
