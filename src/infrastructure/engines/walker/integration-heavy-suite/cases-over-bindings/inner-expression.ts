import { assertionOf } from "../../runner/pieces/cast-shape.ts";
import { findSatisfiesOperand } from "../../runner/pieces/syntax-satisfies.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

export const mapNodeToInnerExpression = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): SyntaxNode => {
  const { syntaxApi, node } = request;
  const inner =
    syntaxApi.isParenthesizedExpression(node) ||
    syntaxApi.isAwaitExpression(node) ||
    syntaxApi.isNonNullExpression(node)
      ? node.expression
      : (assertionOf(request)?.expression ?? findSatisfiesOperand(request));
  return inner === undefined ? node : mapNodeToInnerExpression({ syntaxApi, node: inner });
};
