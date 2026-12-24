import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import { readCheckSetting } from "../../runner/pieces/check-setting.ts";
import { sourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import { calleeRootOf } from "../../runner/pieces/syntax-callee-root.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

type AssertionCheck = {
  readonly binding: CheckBinding;
  readonly assertionNames: ReadonlySet<string>;
};

type RegisteredTest = {
  readonly registration: SyntaxNode;
  readonly callback: SyntaxNode;
};

type CallSite = {
  readonly root: string;
  readonly position: number;
};

type ChainStanding = "runs" | "skipped";

const TEST_NAMES: ReadonlySet<string> = new Set(["it", "test", "fit"]);

const SUITE_NAMES: ReadonlySet<string> = new Set(["describe", "suite", "fdescribe"]);

const SKIPPING_MEMBERS: ReadonlySet<string> = new Set(["skip", "skipIf", "todo"]);

const ASSERTION_NAMES: readonly string[] = ["expect", "assert", "expectTypeOf", "assertType"];

const mapCalleeToMemberNames = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): readonly string[] => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isPropertyAccessExpression(node)) {
    return [node.name.text, ...mapCalleeToMemberNames({ syntaxApi, node: node.expression })];
  }
  return syntaxApi.isCallExpression(node)
    ? mapCalleeToMemberNames({ syntaxApi, node: node.expression })
    : [];
};

const mapCalleeToStanding = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): ChainStanding =>
  mapCalleeToMemberNames(request).some((name) => SKIPPING_MEMBERS.has(name)) ? "skipped" : "runs";

const mapCallToRegisteredName = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly names: ReadonlySet<string>;
}): "registered" | "other" => {
  const { syntaxApi, node, names } = request;
  if (!syntaxApi.isCallExpression(node)) return "other";
  const root = calleeRootOf({ syntaxApi, node: node.expression });
  return root !== undefined && names.has(root.text) ? "registered" : "other";
};

const mapAncestorsToStanding = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode | undefined;
}): ChainStanding => {
  const { syntaxApi, node } = request;
  if (node === undefined) return "runs";
  if (
    syntaxApi.isCallExpression(node) &&
    mapCallToRegisteredName({ syntaxApi, node, names: SUITE_NAMES }) === "registered" &&
    mapCalleeToStanding({ syntaxApi, node: node.expression }) === "skipped"
  ) {
    return "skipped";
  }
  return mapAncestorsToStanding({ syntaxApi, node: node.parent });
};

const mapNodeToRegisteredTest = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): RegisteredTest | undefined => {
  const { syntaxApi, node } = request;
  if (
    !syntaxApi.isCallExpression(node) ||
    mapCallToRegisteredName({ syntaxApi, node, names: TEST_NAMES }) === "other" ||
    mapCalleeToStanding({ syntaxApi, node: node.expression }) === "skipped" ||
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
  const root = calleeRootOf({ syntaxApi, node: node.expression });
  return root === undefined ? undefined : { root: root.text, position: node.pos };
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
        value: [{ binding, assertionNames: new Set([...ASSERTION_NAMES, ...names.value]) }],
      };
    }),
  });

const mapTestToUnassertedChecks = (request: {
  readonly test: RegisteredTest;
  readonly calls: readonly CallSite[];
  readonly checks: readonly AssertionCheck[];
}): readonly AssertionCheck[] => {
  const { callback } = request.test;
  const reached = request.calls.filter(
    ({ position }) => position >= callback.pos && position < callback.end,
  );
  return request.checks.filter(({ assertionNames }) =>
    reached.every(({ root }) => !assertionNames.has(root)),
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
