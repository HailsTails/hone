import { failureDetailOf } from "../../domain/failure-detail.ts";
import type { ParserText } from "../../domain/report/parser-text.ts";

export const createNodeText = (request: { readonly thrown: unknown }): ParserText<"node"> => ({
  kind: "parser-text",
  parser: "node",
  text: failureDetailOf(request),
});
