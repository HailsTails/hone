import type { ParserText } from "../report/parser-text.ts";

export type TemporaryDirectoryFailure =
  | { readonly kind: "inside-repository" }
  | { readonly kind: "path-not-absolute"; readonly path: string }
  | { readonly kind: "unremoved"; readonly path: string; readonly detail: ParserText<"node"> }
  | ParserText<"node">;
