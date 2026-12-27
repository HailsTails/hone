import type { ParserText } from "../../../domain/report/parser-text.ts";

export type TemporaryDirectoryFailure =
  | { readonly kind: "inside-repository" }
  | { readonly kind: "path-not-absolute"; readonly path: string }
  | { readonly kind: "unremoved"; readonly path: string; readonly detail: string }
  | { readonly kind: "use-threw"; readonly text: string }
  | ParserText<"node">;
