import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

export type MemberPath = readonly string[];

export type HeldMember = { readonly holder: SyntaxNode; readonly member: string };

type SyntaxRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

export const COMPUTED_MEMBER = "[]";

export const CALLED = "()";

export const mapNameToMember = (request: SyntaxRequest): string => {
  const { syntaxApi, node } = request;
  return syntaxApi.isIdentifier(node) ||
    syntaxApi.isStringLiteralLike(node) ||
    syntaxApi.isNumericLiteral(node)
    ? node.text
    : COMPUTED_MEMBER;
};

const mapIndexToMember = (request: SyntaxRequest): string =>
  request.syntaxApi.isIdentifier(request.node) ? COMPUTED_MEMBER : mapNameToMember(request);

export const mapAccessToHeldMember = (request: SyntaxRequest): HeldMember | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isPropertyAccessExpression(node)) {
    return { holder: node.expression, member: node.name.text };
  }
  return syntaxApi.isElementAccessExpression(node)
    ? {
        holder: node.expression,
        member: mapIndexToMember({ syntaxApi, node: node.argumentExpression }),
      }
    : undefined;
};

const addToIndex = (request: { readonly member: string; readonly skipped: number }): string => {
  const index = Number(request.member);
  return Number.isNaN(index) ? request.member : String(index + request.skipped);
};

export const mapPatternElementToPath = (
  request: SyntaxRequest & { readonly members: MemberPath },
): MemberPath => {
  const { syntaxApi, node, members } = request;
  if (!syntaxApi.isBindingElement(node)) return members;
  if (syntaxApi.isObjectBindingPattern(node.parent)) {
    return node.dotDotDotToken === undefined
      ? [mapNameToMember({ syntaxApi, node: node.propertyName ?? node.name }), ...members]
      : members;
  }
  const position = node.parent.elements.indexOf(node);
  if (node.dotDotDotToken === undefined) return [String(position), ...members];
  const [member, ...rest] = members;
  return member === undefined ? members : [addToIndex({ member, skipped: position }), ...rest];
};
