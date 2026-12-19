import type { Identifier, SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";

export const mapIdentifierToRole = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: Identifier;
}): "a-read" | "a-label" => {
  const { syntaxApi, node } = request;
  const parent = node.parent;
  const memberName = syntaxApi.isPropertyAccessExpression(parent) && parent.name === node;
  const key = syntaxApi.isPropertyAssignment(parent) && parent.name === node;
  const bindingKey = syntaxApi.isBindingElement(parent) && parent.propertyName === node;
  return memberName || key || bindingKey ? "a-label" : "a-read";
};
