import type { SyntaxApi, SyntaxNode } from "../toolchain/typescript-parse.ts";

export const findSatisfiesOperand = (request: {
  readonly node: SyntaxNode;
  readonly syntaxApi: SyntaxApi;
}): SyntaxNode | undefined => {
  const { node, syntaxApi } = request;
  if (node.kind !== syntaxApi.SyntaxKind.SatisfiesExpression) return undefined;
  return syntaxApi.isSatisfiesExpression(node) ? node.expression : undefined;
};
