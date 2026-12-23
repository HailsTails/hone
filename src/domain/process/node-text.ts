import { failureDetailOf } from "../failure-detail.ts";
import type { ParserText } from "../report/parser-text.ts";

export const createNodeText = (request: { readonly thrown: unknown }): ParserText<"node"> => ({
  kind: "parser-text",
  parser: "node",
  text: failureDetailOf(request),
});
