import type { CallExpression, SyntaxApi, SyntaxNode } from "../toolchain/typescript-parse.ts";

type ModuleMockReceivers = readonly ["vi", "jest"];

type ModuleMockReceiver = ModuleMockReceivers[number];

export const MODULE_MOCK_RECEIVERS: ModuleMockReceivers = ["vi", "jest"];

const MODULE_MOCK_METHODS: Readonly<Record<ModuleMockReceiver, ReadonlySet<string>>> = {
  vi: new Set(["mock"]),
  jest: new Set(["mock", "doMock", "unstable_mockModule"]),
};

export const mapNodeToModuleMock = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly receiver: ModuleMockReceiver;
}): CallExpression | undefined => {
  const { syntaxApi, node, receiver } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = node.expression;
  return syntaxApi.isPropertyAccessExpression(callee) &&
    MODULE_MOCK_METHODS[receiver].has(callee.name.text) &&
    syntaxApi.isIdentifier(callee.expression) &&
    callee.expression.text === receiver
    ? node
    : undefined;
};
