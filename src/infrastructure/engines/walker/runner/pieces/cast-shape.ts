import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../toolchain/typescript-parse.ts";
import { sourceSnippetAt } from "./source-snippet.ts";
import { withoutParentheses } from "./syntax-parentheses.ts";
import { findSatisfiesOperand } from "./syntax-satisfies.ts";

export type Assertion = {
  readonly node: SyntaxNode;
  readonly expression: SyntaxNode;
  readonly type: SyntaxNode;
  readonly form: "as" | "angle-bracket";
};

export type AnyBearing = "any-bearing" | "any-free";

export type CastShape =
  | "const-assertion"
  | "unknown-widening"
  | "through-unknown"
  | "type-assertion";

export const castSnippetAt = (request: {
  readonly sourceFile: SyntaxTree;
  readonly position: number;
}): string => sourceSnippetAt({ source: request.sourceFile.text, position: request.position });

export const assertionOf = (request: {
  readonly node: SyntaxNode;
  readonly syntaxApi: SyntaxApi;
}): Assertion | undefined => {
  const { node, syntaxApi } = request;
  if (syntaxApi.isAsExpression(node))
    return { node, expression: node.expression, type: node.type, form: "as" };
  if (syntaxApi.isTypeAssertionExpression(node))
    return { node, expression: node.expression, type: node.type, form: "angle-bracket" };
  return undefined;
};

export const mapNodeToExpressionWithoutAssertion = (request: {
  readonly node: SyntaxNode;
  readonly syntaxApi: SyntaxApi;
}): SyntaxNode => {
  const { syntaxApi } = request;
  const node = withoutParentheses(request);
  const operand = syntaxApi.isNonNullExpression(node)
    ? node.expression
    : assertionOf({ node, syntaxApi })?.expression;
  return operand === undefined
    ? node
    : mapNodeToExpressionWithoutAssertion({ node: operand, syntaxApi });
};

const anyBearingFound = (request: {
  readonly typeNode: SyntaxNode;
  readonly syntaxApi: SyntaxApi;
}): "any-bearing" | undefined =>
  anyBearingOf(request) === "any-bearing" ? "any-bearing" : undefined;

export const anyBearingOf = (request: {
  readonly typeNode: SyntaxNode;
  readonly syntaxApi: SyntaxApi;
}): AnyBearing => {
  const { typeNode, syntaxApi } = request;
  if (typeNode.kind === syntaxApi.SyntaxKind.AnyKeyword) return "any-bearing";
  return (
    syntaxApi.forEachChild(typeNode, (child) => anyBearingFound({ typeNode: child, syntaxApi })) ??
    "any-free"
  );
};

const wrappedOperand = (request: {
  readonly node: SyntaxNode;
  readonly syntaxApi: SyntaxApi;
}): SyntaxNode | undefined => {
  const { node, syntaxApi } = request;
  if (syntaxApi.isNonNullExpression(node)) return node.expression;
  return findSatisfiesOperand({ node, syntaxApi });
};

const unwrappedExpression = (request: {
  readonly node: SyntaxNode;
  readonly syntaxApi: SyntaxApi;
}): SyntaxNode => {
  const node = withoutParentheses(request);
  const operand = wrappedOperand({ ...request, node });
  return operand === undefined
    ? node
    : unwrappedExpression({ node: operand, syntaxApi: request.syntaxApi });
};

const unknownTypeOf = (request: {
  readonly typeNode: SyntaxNode;
  readonly syntaxApi: SyntaxApi;
}): "unknown" | "other" =>
  request.typeNode.kind === request.syntaxApi.SyntaxKind.UnknownKeyword ? "unknown" : "other";

const constTypeOf = (request: {
  readonly typeNode: SyntaxNode;
  readonly syntaxApi: SyntaxApi;
}): "const" | "other" => {
  const { typeNode, syntaxApi } = request;
  if (!syntaxApi.isTypeReferenceNode(typeNode) || !syntaxApi.isIdentifier(typeNode.typeName))
    return "other";
  return typeNode.typeName.text === "const" ? "const" : "other";
};

export const mapAssertionToUnknownOperand = (request: {
  readonly assertion: Assertion;
  readonly syntaxApi: SyntaxApi;
}): Assertion | undefined => {
  const { assertion, syntaxApi } = request;
  const operand = assertionOf({
    node: unwrappedExpression({ node: assertion.expression, syntaxApi }),
    syntaxApi,
  });
  return operand !== undefined && unknownTypeOf({ typeNode: operand.type, syntaxApi }) === "unknown"
    ? operand
    : undefined;
};

export const castShapeOf = (request: {
  readonly assertion: Assertion;
  readonly syntaxApi: SyntaxApi;
}): CastShape => {
  const { assertion, syntaxApi } = request;
  if (mapAssertionToUnknownOperand(request) !== undefined) return "through-unknown";
  if (unknownTypeOf({ typeNode: assertion.type, syntaxApi }) === "unknown")
    return "unknown-widening";
  if (constTypeOf({ typeNode: assertion.type, syntaxApi }) === "const") return "const-assertion";
  return "type-assertion";
};
