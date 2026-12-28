import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import { mapNodeToInnerExpression } from "./inner-expression.ts";
import { type MemberPath, mapAccessToHeldMember, mapNameToMember } from "./member-path.ts";

export type AssignedValue = {
  readonly name: SyntaxNode;
  readonly members: MemberPath;
  readonly assigned: SyntaxNode;
  readonly within: MemberPath;
};

type TargetRequest = {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly assigned: SyntaxNode;
  readonly within: MemberPath;
};

const mapNameTargetToAssignedValues = (
  request: TargetRequest & { readonly members: MemberPath },
): readonly AssignedValue[] => {
  const { syntaxApi, assigned, within, members } = request;
  const node = mapNodeToInnerExpression(request);
  if (syntaxApi.isIdentifier(node)) return [{ name: node, members, assigned, within }];
  const held = mapAccessToHeldMember({ syntaxApi, node });
  return held === undefined
    ? []
    : mapNameTargetToAssignedValues({
        ...request,
        node: held.holder,
        members: [held.member, ...members],
      });
};

const mapPropertyToAssignedValues = (request: TargetRequest): readonly AssignedValue[] => {
  const { syntaxApi, node, within } = request;
  if (syntaxApi.isShorthandPropertyAssignment(node)) {
    return mapTargetToAssignedValues({
      ...request,
      node: node.name,
      within: [...within, node.name.text],
    });
  }
  return syntaxApi.isPropertyAssignment(node)
    ? mapTargetToAssignedValues({
        ...request,
        node: node.initializer,
        within: [...within, mapNameToMember({ syntaxApi, node: node.name })],
      })
    : [];
};

const mapTargetToAssignedValues = (request: TargetRequest): readonly AssignedValue[] => {
  const { syntaxApi, within } = request;
  const node = mapNodeToInnerExpression(request);
  if (syntaxApi.isObjectLiteralExpression(node)) {
    return node.properties.flatMap((property) =>
      mapPropertyToAssignedValues({ ...request, node: property }),
    );
  }
  return syntaxApi.isArrayLiteralExpression(node)
    ? node.elements.flatMap((element, position) =>
        mapTargetToAssignedValues({
          ...request,
          node: element,
          within: [...within, String(position)],
        }),
      )
    : mapNameTargetToAssignedValues({ ...request, node, members: [] });
};

export const mapNodeToAssignedValues = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): readonly AssignedValue[] => {
  const { syntaxApi, node } = request;
  return syntaxApi.isBinaryExpression(node) &&
    (node.operatorToken.kind === syntaxApi.SyntaxKind.EqualsToken ||
      node.operatorToken.kind === syntaxApi.SyntaxKind.QuestionQuestionEqualsToken ||
      node.operatorToken.kind === syntaxApi.SyntaxKind.BarBarEqualsToken)
    ? mapTargetToAssignedValues({ syntaxApi, node: node.left, assigned: node.right, within: [] })
    : [];
};
