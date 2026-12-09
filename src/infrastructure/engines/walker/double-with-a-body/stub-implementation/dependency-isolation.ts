import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { testFileEligibility } from "../../runner/pieces/source-scope.ts";
import { sourceSnippetAt } from "../../runner/pieces/source-snippet.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

const JEST_FACTORY_EDITION: WrittenEdition = "2";

type StubCall = {
  readonly name: string;
  readonly receiver: SyntaxNode;
  readonly argumentCount: number;
};

const mapCallToFactoryReceiver = (request: {
  readonly call: StubCall;
  readonly syntaxApi: SyntaxApi;
}): string | undefined => {
  const { call, syntaxApi } = request;
  return call.name === "fn" && call.argumentCount > 0 && syntaxApi.isIdentifier(call.receiver)
    ? call.receiver.text
    : undefined;
};

const createStubBindingSelector = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly syntaxApi: SyntaxApi;
}) => {
  const { bindings, syntaxApi } = request;
  const jestBindings = bindings.filter(
    ({ edition }) =>
      mapEditionToReach({ edition, introducedIn: JEST_FACTORY_EDITION }) === "reached",
  );
  return (call: StubCall) => {
    if (call.name === "mockImplementation") return bindings;
    const factory = mapCallToFactoryReceiver({ call, syntaxApi });
    if (factory === "vi") return bindings;
    return factory === "jest" ? jestBindings : [];
  };
};

export const check: WalkerPiece = {
  createCheck: ({ bindings, repository, syntaxApi }) => {
    const selectBindings = createStubBindingSelector({ bindings, syntaxApi });
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          if (testFileEligibility({ file, testFiles: repository.testFiles }) === "skipped") {
            return { outcome: "ok", value: { kind: "skipped" } };
          }
          return {
            outcome: "ok",
            value: {
              kind: "syntax",
              createObservers: ({ sourceFile, createAnchor }) => {
                const hits: PieceHit[] = [];
                return {
                  readNode: ({ node }) => {
                    if (!syntaxApi.isCallExpression(node)) return;
                    const callee = node.expression;
                    if (!syntaxApi.isPropertyAccessExpression(callee)) return;
                    const findingBindings = selectBindings({
                      name: callee.name.text,
                      receiver: callee.expression,
                      argumentCount: node.arguments.length,
                    });
                    if (findingBindings.length === 0) return;
                    const position = node.getStart(sourceFile);
                    const anchor = createAnchor({ position });
                    const snippet = sourceSnippetAt({ source: sourceFile.text, position });
                    hits.push(
                      ...findingBindings.map(({ address }) => ({
                        check: address,
                        anchor,
                        snippet,
                      })),
                    );
                  },
                  readHits: () => hits,
                };
              },
            },
          };
        },
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
