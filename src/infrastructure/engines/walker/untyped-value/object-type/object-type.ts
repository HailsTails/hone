import { typescriptFilesOf } from "../../../../../domain/repository/checked-tree.ts";
import { createSyntaxNodeCheck } from "../../runner/pieces/syntax-node-check.ts";

export const check = createSyntaxNodeCheck({
  eligibility: ({ file }) =>
    typescriptFilesOf({ tracked: [file] }).length === 0 ? "skipped" : "eligible",
  found: ({ syntaxApi, node }) =>
    node.kind === syntaxApi.SyntaxKind.ObjectKeyword ? { at: node, snippet: "object" } : undefined,
});
