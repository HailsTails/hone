import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import type { TestBodyForm } from "./test-body-logic.ts";
import { mapExpressionToRoot } from "./test-callback.ts";

type MatchRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

export const PARTIAL_OBJECT_MATCH: TestBodyForm = {
  introducedIn: "1",
  describes: "an-assertion-shape",
  remedy: {
    fix: "A partial match passes when the unit gives back more than it should. Assert the whole value with toEqual, binding what only the run knows. For a negated match, assert the whole expected value when it is known, or the forbidden property directly.",
    form: "a-partial-object-match",
  },
};

export const TYPE_ONLY_MATCH: TestBodyForm = {
  introducedIn: "5",
  describes: "an-assertion-shape",
  remedy: {
    fix: "A type match passes whatever value of that type the unit gives back. Write the value out, taking what only the run knows from the fake that supplies it. For a function, assert the very function the unit should pass on, or call it and assert what it does.",
    form: "a-type-only-match",
  },
};

const PARTIAL_MATCHERS: ReadonlyMap<string, TestBodyForm> = new Map([
  ["toMatchObject", PARTIAL_OBJECT_MATCH],
  ["objectContaining", PARTIAL_OBJECT_MATCH],
  ["any", TYPE_ONLY_MATCH],
]);

export const findPartialMatchForm = (request: MatchRequest): TestBodyForm | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = node.expression;
  if (!syntaxApi.isPropertyAccessExpression(callee)) return undefined;
  const form = PARTIAL_MATCHERS.get(callee.name.text);
  if (form === undefined) return undefined;
  const root = mapExpressionToRoot({ syntaxApi, node: callee });
  return syntaxApi.isIdentifier(root) && root.text === "expect" ? form : undefined;
};
