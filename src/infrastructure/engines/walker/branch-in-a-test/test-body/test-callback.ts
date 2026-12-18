import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

type CallbackRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

const TEST_NAMES: ReadonlySet<string> = new Set(["it", "test"]);

export const mapExpressionToRoot = (request: CallbackRequest): SyntaxNode => {
  const { syntaxApi, node } = request;
  const inner =
    syntaxApi.isAwaitExpression(node) ||
    syntaxApi.isParenthesizedExpression(node) ||
    syntaxApi.isCallExpression(node) ||
    syntaxApi.isPropertyAccessExpression(node) ||
    syntaxApi.isElementAccessExpression(node)
      ? node.expression
      : undefined;
  return inner === undefined ? node : mapExpressionToRoot({ syntaxApi, node: inner });
};

export const mapFunctionToTestBody = (request: CallbackRequest): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isArrowFunction(node) && !syntaxApi.isFunctionExpression(node)) return undefined;
  const registration = node.parent;
  if (!syntaxApi.isBlock(node.body) || !syntaxApi.isCallExpression(registration)) return undefined;
  const root = mapExpressionToRoot({ syntaxApi, node: registration.expression });
  return syntaxApi.isIdentifier(root) && TEST_NAMES.has(root.text) ? node.body : undefined;
};
