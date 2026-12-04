import type { CallExpression, SyntaxApi, SyntaxNode } from "../toolchain/typescript-parse.ts";

export const mapNodeToModuleMock = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): CallExpression | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = node.expression;
  return syntaxApi.isPropertyAccessExpression(callee) &&
    callee.name.text === "mock" &&
    syntaxApi.isIdentifier(callee.expression) &&
    callee.expression.text === "vi"
    ? node
    : undefined;
};
