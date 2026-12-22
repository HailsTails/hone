import type { CallExpression, SyntaxApi, SyntaxNode } from "../toolchain/typescript-parse.ts";
import { mapNodeToExpressionWithoutAssertion } from "./cast-shape.ts";

type ModuleMockReceivers = readonly ["vi", "jest"];

type ModuleMockReceiver = ModuleMockReceivers[number];

export const MODULE_MOCK_RECEIVERS: ModuleMockReceivers = ["vi", "jest"];

const MODULE_MOCK_METHODS: Readonly<Record<ModuleMockReceiver, ReadonlySet<string>>> = {
  vi: new Set(["mock"]),
  jest: new Set(["mock", "doMock", "unstable_mockModule"]),
};

type SyntaxRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };
type ModuleMockRequest = SyntaxRequest & { readonly receiver: ModuleMockReceiver };
type ReadExpression = (request: SyntaxRequest) => SyntaxNode;

const mapCallToModuleMock = (
  request: ModuleMockRequest,
  readExpression: ReadExpression,
): CallExpression | undefined => {
  const { syntaxApi, node, receiver } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = readExpression({ syntaxApi, node: node.expression });
  if (!syntaxApi.isPropertyAccessExpression(callee)) return undefined;
  const root = readExpression({ syntaxApi, node: callee.expression });
  return MODULE_MOCK_METHODS[receiver].has(callee.name.text) &&
    syntaxApi.isIdentifier(root) &&
    root.text === receiver
    ? node
    : undefined;
};

export const mapNodeToModuleMock = (request: ModuleMockRequest): CallExpression | undefined =>
  mapCallToModuleMock(request, ({ node }) => node);

export const mapNodeToModuleMockThroughAssertion = (
  request: ModuleMockRequest,
): CallExpression | undefined => mapCallToModuleMock(request, mapNodeToExpressionWithoutAssertion);
