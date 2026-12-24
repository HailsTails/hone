import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import { readCheckSetting } from "../../runner/pieces/check-setting.ts";
import { sourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import {
  CONDITIONAL_AND_TODO_MEMBERS,
  FOCUSED_MEMBERS,
  SKIPPED_BARE_NAMES,
  SKIPPED_MEMBERS,
  SUITE_NAMES,
  SUITE_ROOTS,
  TEST_CASE_ROOTS,
} from "../../runner/pieces/test-names.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

type CallChain = readonly [string, ...string[]];

type AssertionCheck = {
  readonly binding: CheckBinding;
  readonly assertionChains: readonly CallChain[];
};

type RegisteredTest = {
  readonly registration: SyntaxNode;
  readonly callback: SyntaxNode;
};

type CallSite = {
  readonly chain: CallChain;
  readonly position: number;
};

type CallKind = "test" | "skipped-test" | "suite" | "skipped-suite" | "other";

const BUILT_IN_ASSERTIONS: readonly string[] = ["expect", "assert", "expectTypeOf", "assertType"];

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

const mapCalleeToChain = (request: {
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

const mapCallToKind = (request: {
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

const mapAncestorsToStanding = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode | undefined;
}): "runs" | "skipped" => {
  const { syntaxApi, node } = request;
  if (node === undefined) return "runs";
  const kind = mapCallToKind({ syntaxApi, node });
  if (kind === "skipped-suite" || kind === "skipped-test") return "skipped";
  return mapAncestorsToStanding({ syntaxApi, node: node.parent });
};

const mapNodeToRegisteredTest = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): RegisteredTest | undefined => {
  const { syntaxApi, node } = request;
  if (
    !syntaxApi.isCallExpression(node) ||
    mapCallToKind(request) !== "test" ||
    mapAncestorsToStanding({ syntaxApi, node: node.parent }) === "skipped"
  ) {
    return undefined;
  }
  const callback = node.arguments.find(
    (argument) => syntaxApi.isArrowFunction(argument) || syntaxApi.isFunctionExpression(argument),
  );
  return callback === undefined ? undefined : { registration: node, callback };
};

const mapNodeToCallSite = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): CallSite | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const chain = mapCalleeToChain({ syntaxApi, node: node.expression });
  return chain === undefined ? undefined : { chain, position: node.pos };
};

const mapNameToChain = (name: string): CallChain => {
  const [root = name, ...members] = name.split(".");
  return [root, ...members];
};

const createAssertionChecks = (request: {
  readonly bindings: readonly CheckBinding[];
}): Result<readonly AssertionCheck[], PieceFailure> =>
  gatheredOutcomes({
    outcomes: request.bindings.map((binding): Result<readonly AssertionCheck[], PieceFailure> => {
      const names = readCheckSetting({ binding, name: "assertionNames", kind: "text-list" });
      if (names.outcome === "failed") return names;
      return {
        outcome: "ok",
        value: [
          {
            binding,
            assertionChains: [...BUILT_IN_ASSERTIONS, ...names.value].map(mapNameToChain),
          },
        ],
      };
    }),
  });

const mapCallToAssertion = (request: {
  readonly call: CallSite;
  readonly assertionChains: readonly CallChain[];
}): "assertion" | "other" =>
  request.assertionChains.some((assertion) =>
    assertion.every((name, index) => request.call.chain[index] === name),
  )
    ? "assertion"
    : "other";

const mapTestToUnassertedChecks = (request: {
  readonly test: RegisteredTest;
  readonly calls: readonly CallSite[];
  readonly checks: readonly AssertionCheck[];
}): readonly AssertionCheck[] => {
  const { callback } = request.test;
  const reached = request.calls.filter(
    ({ position }) => position >= callback.pos && position < callback.end,
  );
  return request.checks.filter(({ assertionChains }) =>
    reached.every((call) => mapCallToAssertion({ call, assertionChains }) === "other"),
  );
};

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, syntaxApi }) => {
    const settled = createAssertionChecks({ bindings });
    if (settled.outcome === "failed") return settled;
    const checks = settled.value;
    return {
      outcome: "ok",
      value: {
        createFileCheck: () => ({
          outcome: "ok",
          value: {
            kind: "syntax",
            createObservers: ({ sourceFile, createAnchor }) => {
              const tests: RegisteredTest[] = [];
              const calls: CallSite[] = [];
              return {
                readNode: ({ node }) => {
                  const test = mapNodeToRegisteredTest({ syntaxApi, node });
                  if (test !== undefined) tests.push(test);
                  const call = mapNodeToCallSite({ syntaxApi, node });
                  if (call !== undefined) calls.push(call);
                },
                readHits: () =>
                  tests.flatMap((test): readonly PieceHit[] => {
                    const anchor = createAnchor({
                      position: test.registration.getStart(sourceFile),
                    });
                    const snippet = sourceSnippetOf(test.registration.getText(sourceFile));
                    return mapTestToUnassertedChecks({ test, calls, checks }).map(
                      ({ binding }) => ({ check: binding.address, anchor, snippet }),
                    );
                  }),
              };
            },
          },
        }),
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
