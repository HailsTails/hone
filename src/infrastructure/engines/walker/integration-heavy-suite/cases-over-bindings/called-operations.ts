import { mapCalleeToChain } from "../../runner/pieces/test-calls.ts";
import { SUITE_ROOTS, TEST_CASE_ROOTS } from "../../runner/pieces/test-names.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import type { ReadOperations } from "./traced-operations.ts";

const TEST_RUNNER_NAMES: ReadonlySet<string> = new Set([
  ...TEST_CASE_ROOTS,
  ...SUITE_ROOTS,
  "expect",
]);

const findCalled = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isCallExpression(node) || syntaxApi.isNewExpression(node)) return node.expression;
  return syntaxApi.isJsxOpeningElement(node) || syntaxApi.isJsxSelfClosingElement(node)
    ? node.tagName
    : undefined;
};

export const mapCallToOperations = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly readOperations: ReadOperations;
}): readonly string[] => {
  const { syntaxApi } = request;
  const called = findCalled(request);
  if (called === undefined) return [];
  const chain = mapCalleeToChain({ syntaxApi, node: called });
  return chain !== undefined && TEST_RUNNER_NAMES.has(chain[0])
    ? []
    : request.readOperations(called);
};
