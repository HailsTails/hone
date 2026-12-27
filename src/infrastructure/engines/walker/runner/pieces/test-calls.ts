import type { SyntaxApi, SyntaxNode } from "../toolchain/typescript-parse.ts";
import {
  CONDITIONAL_AND_TODO_MEMBERS,
  FOCUSED_MEMBERS,
  SKIPPED_BARE_NAMES,
  SKIPPED_MEMBERS,
  SUITE_NAMES,
  SUITE_ROOTS,
  TEST_CASE_ROOTS,
} from "./test-names.ts";

export type CallChain = readonly [string, ...string[]];

export type CallKind = "test" | "skipped-test" | "suite" | "skipped-suite" | "other";

const TEST_FORM_MEMBERS: ReadonlySet<string> = new Set([
  "each",
  "for",
  "concurrent",
  "sequential",
  "fails",
  ...FOCUSED_MEMBERS,
]);

const SKIPPING_MEMBERS: ReadonlySet<string> = new Set([
  ...SKIPPED_MEMBERS,
  ...CONDITIONAL_AND_TODO_MEMBERS,
]);

const SUITE_MEMBERS: ReadonlySet<string> = new Set(SUITE_NAMES);

const appendLink = (request: {
  readonly chain: CallChain | undefined;
  readonly name: string;
}): CallChain | undefined =>
  request.chain === undefined ? undefined : [...request.chain, request.name];

export const mapCalleeToChain = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): CallChain | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isIdentifier(node)) return [node.text];
  if (syntaxApi.isPropertyAccessExpression(node)) {
    return appendLink({
      chain: mapCalleeToChain({ syntaxApi, node: node.expression }),
      name: node.name.text,
    });
  }
  if (
    syntaxApi.isElementAccessExpression(node) &&
    syntaxApi.isStringLiteralLike(node.argumentExpression)
  ) {
    return appendLink({
      chain: mapCalleeToChain({ syntaxApi, node: node.expression }),
      name: node.argumentExpression.text,
    });
  }
  if (syntaxApi.isCallExpression(node) || syntaxApi.isParenthesizedExpression(node)) {
    return mapCalleeToChain({ syntaxApi, node: node.expression });
  }
  return syntaxApi.isTaggedTemplateExpression(node)
    ? mapCalleeToChain({ syntaxApi, node: node.tag })
    : undefined;
};

const mapOptionsToStanding = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): "runs" | "skipped" => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return "runs";
  return node.arguments.some(
    (argument) =>
      syntaxApi.isObjectLiteralExpression(argument) &&
      argument.properties.some(
        (property) =>
          property.name !== undefined &&
          syntaxApi.isIdentifier(property.name) &&
          SKIPPING_MEMBERS.has(property.name.text) &&
          !(
            syntaxApi.isPropertyAssignment(property) &&
            property.initializer.kind === syntaxApi.SyntaxKind.FalseKeyword
          ),
      ),
  )
    ? "skipped"
    : "runs";
};

export const mapCallToKind = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): CallKind => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return "other";
  const chain = mapCalleeToChain({ syntaxApi, node: node.expression });
  if (chain === undefined) return "other";
  const [root, ...members] = chain;
  const skipped =
    SKIPPED_BARE_NAMES.has(root) ||
    members.some((member) => SKIPPING_MEMBERS.has(member)) ||
    mapOptionsToStanding(request) === "skipped";
  if (
    TEST_CASE_ROOTS.has(root) &&
    members.every((member) => TEST_FORM_MEMBERS.has(member) || SKIPPING_MEMBERS.has(member))
  ) {
    return skipped ? "skipped-test" : "test";
  }
  if (
    SUITE_ROOTS.has(root) ||
    (TEST_CASE_ROOTS.has(root) && members.some((member) => SUITE_MEMBERS.has(member)))
  ) {
    return skipped ? "skipped-suite" : "suite";
  }
  return "other";
};
