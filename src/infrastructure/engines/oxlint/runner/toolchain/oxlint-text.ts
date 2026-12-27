import type { ParserText } from "../../../../../domain/report/parser-text.ts";

export const createOxlintText = (request: { readonly text: string }): ParserText<"oxlint"> => ({
  kind: "parser-text",
  parser: "oxlint",
  text: request.text,
});
