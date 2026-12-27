import { mapCalleeToChain } from "../../runner/pieces/test-calls.ts";
import { TEST_CASE_ROOTS } from "../../runner/pieces/test-names.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import { type AssignedValue, mapNodeToAssignedValues } from "./assigned-values.ts";

export type ReadDeclarations = (node: SyntaxNode) => readonly SyntaxNode[];

export type ValueSources = {
  readonly readDeclarations: ReadDeclarations;
  readonly readAssignedValues: (declaration: SyntaxNode) => readonly AssignedValue[];
  readonly readReturnedValues: (callable: SyntaxNode) => readonly SyntaxNode[];
};

type SyntaxRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

const CALLS_GIVEN_THE_TEST_CONTEXT: ReadonlySet<string> = new Set([
  ...TEST_CASE_ROOTS,
  "beforeEach",
]);

export const mapNodeToCallable = (request: SyntaxRequest): "callable" | "other" => {
  const { syntaxApi, node } = request;
  return syntaxApi.isArrowFunction(node) ||
    syntaxApi.isFunctionExpression(node) ||
    syntaxApi.isFunctionDeclaration(node) ||
    syntaxApi.isMethodDeclaration(node)
    ? "callable"
    : "other";
};

const findCallable = (request: SyntaxRequest): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isSourceFile(node)) return undefined;
  return mapNodeToCallable(request) === "callable"
    ? node
    : findCallable({ syntaxApi, node: node.parent });
};

const findReturnedValue = (
  request: SyntaxRequest,
):
  | { readonly callable: SyntaxNode | undefined; readonly returnedValue: SyntaxNode }
  | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isArrowFunction(node) && !syntaxApi.isBlock(node.body)) {
    return { callable: node, returnedValue: node.body };
  }
  return syntaxApi.isReturnStatement(node) && node.expression !== undefined
    ? { callable: findCallable(request), returnedValue: node.expression }
    : undefined;
};

const mapDeclarationToHolder = (request: SyntaxRequest): SyntaxNode => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isParameter(node) || node.parent.parameters[0] !== node) return node;
  const call = node.parent.parent;
  if (!syntaxApi.isCallExpression(call)) return node;
  const chain = mapCalleeToChain({ syntaxApi, node: call.expression });
  return chain !== undefined && CALLS_GIVEN_THE_TEST_CONTEXT.has(chain[0])
    ? node.getSourceFile()
    : node;
};

const listNodes = (request: SyntaxRequest): readonly SyntaxNode[] => {
  const nodes: SyntaxNode[] = [];
  const readNode = (node: SyntaxNode): void => {
    nodes.push(node);
    request.syntaxApi.forEachChild(node, readNode);
  };
  readNode(request.node);
  return nodes;
};

export const createValueSources = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly sourceFile: SyntaxNode;
  readonly readDeclarations: ReadDeclarations;
}): ValueSources => {
  const { syntaxApi, readDeclarations } = request;
  const nodes = listNodes({ syntaxApi, node: request.sourceFile });
  const assigned = Map.groupBy(
    nodes.flatMap((node) =>
      mapNodeToAssignedValues({ syntaxApi, node }).flatMap((assignedValue) =>
        readDeclarations(assignedValue.name).map((declaration) => ({
          holder: mapDeclarationToHolder({ syntaxApi, node: declaration }),
          assignedValue,
        })),
      ),
    ),
    ({ holder }) => holder,
  );
  const returned = Map.groupBy(
    nodes.flatMap((node) => findReturnedValue({ syntaxApi, node }) ?? []),
    ({ callable }) => callable,
  );
  return {
    readDeclarations,
    readAssignedValues: (declaration) =>
      (assigned.get(mapDeclarationToHolder({ syntaxApi, node: declaration })) ?? []).map(
        ({ assignedValue }) => assignedValue,
      ),
    readReturnedValues: (callable) =>
      (returned.get(callable) ?? []).map(({ returnedValue }) => returnedValue),
  };
};
