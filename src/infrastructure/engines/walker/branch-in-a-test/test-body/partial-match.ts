import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import type { TestBodyForm } from "./test-body-logic.ts";
import { mapExpressionToRoot } from "./test-callback.ts";

type MatchRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

const PARTIAL_MATCHERS: ReadonlySet<string> = new Set(["toMatchObject", "objectContaining"]);

export const PARTIAL_OBJECT_MATCH: TestBodyForm = {
  introducedIn: "1",
  describes: "an-assertion-shape",
  remedy: {
    fix: "A partial match passes when the unit gives back more than it should. Assert the whole value with toEqual, binding what only the run knows. For a negated match, assert the whole expected value when it is known, or the forbidden property directly.",
    form: "a-partial-object-match",
  },
};

export const findPartialMatchForm = (request: MatchRequest): TestBodyForm | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = node.expression;
  if (!syntaxApi.isPropertyAccessExpression(callee) || !PARTIAL_MATCHERS.has(callee.name.text))
    return undefined;
  const root = mapExpressionToRoot({ syntaxApi, node: callee });
  return syntaxApi.isIdentifier(root) && root.text === "expect" ? PARTIAL_OBJECT_MATCH : undefined;
};
