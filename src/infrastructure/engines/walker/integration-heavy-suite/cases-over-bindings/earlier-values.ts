import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import { mapNodeToInnerExpression } from "./inner-expression.ts";
import {
  CALLED,
  COMPUTED_MEMBER,
  type MemberPath,
  mapAccessToHeldMember,
  mapNameToMember,
  mapPatternElementToPath,
} from "./member-path.ts";
import { mapNodeToCallable, type ValueSources } from "./value-sources.ts";

export type FollowedValue = { readonly node: SyntaxNode; readonly members: MemberPath };

type EarlierRequest = {
  readonly syntaxApi: SyntaxApi;
  readonly sources: ValueSources;
  readonly traced: FollowedValue;
};

const mapPropertyToMatch = (request: EarlierRequest): "certain" | "possible" | "none" => {
  const { syntaxApi } = request;
  const { node, members } = request.traced;
  if (syntaxApi.isSpreadAssignment(node)) return "possible";
  if (!syntaxApi.isObjectLiteralElement(node) || node.name === undefined) return "none";
  const member = mapNameToMember({ syntaxApi, node: node.name });
  if (member !== members[0]) return "none";
  return member === COMPUTED_MEMBER ? "possible" : "certain";
};

const mapPropertyToValues = (request: EarlierRequest): readonly FollowedValue[] => {
  const { syntaxApi } = request;
  const { node, members } = request.traced;
  const rest = members.slice(1);
  if (syntaxApi.isSpreadAssignment(node)) return [{ node: node.expression, members }];
  if (syntaxApi.isPropertyAssignment(node)) return [{ node: node.initializer, members: rest }];
  return [
    { node: syntaxApi.isShorthandPropertyAssignment(node) ? node.name : node, members: rest },
  ];
};

const findAwaitedList = (request: EarlierRequest): SyntaxNode | undefined => {
  const { syntaxApi } = request;
  const { node } = request.traced;
  return syntaxApi.isCallExpression(node) &&
    syntaxApi.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === "all" &&
    syntaxApi.isIdentifier(node.expression.expression) &&
    node.expression.expression.text === "Promise"
    ? node.arguments[0]
    : undefined;
};

const listChosenNodes = (request: EarlierRequest): readonly SyntaxNode[] => {
  const { syntaxApi } = request;
  const { SyntaxKind } = syntaxApi;
  const { node } = request.traced;
  if (syntaxApi.isConditionalExpression(node)) return [node.whenTrue, node.whenFalse];
  if (!syntaxApi.isBinaryExpression(node)) return [];
  const operator = node.operatorToken.kind;
  if (operator === SyntaxKind.EqualsToken || operator === SyntaxKind.AmpersandAmpersandToken) {
    return [node.right];
  }
  return operator === SyntaxKind.QuestionQuestionToken ||
    operator === SyntaxKind.BarBarToken ||
    operator === SyntaxKind.QuestionQuestionEqualsToken ||
    operator === SyntaxKind.BarBarEqualsToken
    ? [node.left, node.right]
    : [];
};

const mapExpressionToValues = (request: EarlierRequest): readonly FollowedValue[] => {
  const { syntaxApi, sources, traced } = request;
  const { node, members } = traced;
  if (syntaxApi.isIdentifier(node)) {
    return sources.readDeclarations(node).map((declaration) => ({ node: declaration, members }));
  }
  const held = mapAccessToHeldMember({ syntaxApi, node });
  if (held !== undefined) return [{ node: held.holder, members: [held.member, ...members] }];
  if (syntaxApi.isCallExpression(node) || syntaxApi.isNewExpression(node)) {
    const awaited = findAwaitedList(request);
    return [
      awaited === undefined
        ? { node: node.expression, members: [CALLED, ...members] }
        : { node: awaited, members },
    ];
  }
  if (syntaxApi.isObjectLiteralExpression(node)) {
    const properties = node.properties.map((property) => ({
      ...request,
      traced: { node: property, members },
    }));
    const lastCertain = properties.findLastIndex(
      (property) => mapPropertyToMatch(property) === "certain",
    );
    return properties
      .slice(Math.max(lastCertain, 0))
      .filter((property) => mapPropertyToMatch(property) !== "none")
      .flatMap(mapPropertyToValues);
  }
  if (syntaxApi.isArrayLiteralExpression(node)) {
    const [member, ...rest] = members;
    return node.elements
      .filter((_, position) => String(position) === member)
      .map((element) => ({ node: element, members: rest }));
  }
  return listChosenNodes(request).map((chosen) => ({ node: chosen, members }));
};

const mapDeclarationToValues = (request: EarlierRequest): readonly FollowedValue[] => {
  const { syntaxApi } = request;
  const { node, members } = request.traced;
  if (syntaxApi.isBindingElement(node)) {
    return [
      { node: node.parent.parent, members: mapPatternElementToPath({ syntaxApi, node, members }) },
    ];
  }
  return syntaxApi.isVariableDeclaration(node) && node.initializer !== undefined
    ? [{ node: node.initializer, members }]
    : [];
};

const listReturnedValues = (request: EarlierRequest): readonly FollowedValue[] => {
  const { syntaxApi, sources } = request;
  const { node, members } = request.traced;
  const [member, ...rest] = members;
  return member === CALLED && mapNodeToCallable({ syntaxApi, node }) === "callable"
    ? sources.readReturnedValues(node).map((returned) => ({ node: returned, members: rest }))
    : [];
};

const listAssignedValues = (request: EarlierRequest): readonly FollowedValue[] => {
  const { node, members } = request.traced;
  return request.sources
    .readAssignedValues(node)
    .filter((assigned) =>
      assigned.members.every((member, position) => members[position] === member),
    )
    .map(({ members: held, assigned, within }) => ({
      node: assigned,
      members: [...within, ...members.slice(held.length)],
    }));
};

export const mapValueToEarlierValues = (request: EarlierRequest): readonly FollowedValue[] => {
  const { syntaxApi, traced } = request;
  const inner = {
    ...request,
    traced: { ...traced, node: mapNodeToInnerExpression({ syntaxApi, node: traced.node }) },
  };
  return [
    ...mapExpressionToValues(inner),
    ...mapDeclarationToValues(inner),
    ...listReturnedValues(inner),
    ...listAssignedValues(inner),
  ];
};
