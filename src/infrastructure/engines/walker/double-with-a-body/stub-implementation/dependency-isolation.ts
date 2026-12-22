import { ASSERTION_OPERAND_EDITIONS } from "../../../../../domain/rule-set/check-options.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapNodeToExpressionWithoutAssertion } from "../../runner/pieces/cast-shape.ts";
import { sourceSnippetAt } from "../../runner/pieces/source-snippet.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

const JEST_FACTORY_EDITION: WrittenEdition = "2";

type StubCall = {
  readonly name: string;
  readonly receiver: SyntaxNode;
  readonly argumentCount: number;
};

type SyntaxRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

const mapCallToStub = (
  { syntaxApi, node }: SyntaxRequest,
  readExpression: (request: SyntaxRequest) => SyntaxNode,
): StubCall | undefined => {
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = readExpression({ syntaxApi, node: node.expression });
  return syntaxApi.isPropertyAccessExpression(callee)
    ? {
        name: callee.name.text,
        receiver: readExpression({ syntaxApi, node: callee.expression }),
        argumentCount: node.arguments.length,
      }
    : undefined;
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
  createCheck: ({ bindings, syntaxApi }) => {
    const selectBindings = createStubBindingSelector({ bindings, syntaxApi });
    const assertedBindings = bindings.filter(
      ({ edition }) =>
        mapEditionToReach({
          edition,
          introducedIn: ASSERTION_OPERAND_EDITIONS["stub-implementation"],
        }) === "reached",
    );
    const selectAssertedBindings = createStubBindingSelector({
      bindings: assertedBindings,
      syntaxApi,
    });
    const selectFindingBindings = (node: SyntaxNode) => {
      const request = { syntaxApi, node };
      const ordinary = mapCallToStub(request, ({ node }) => node);
      const direct = ordinary === undefined ? [] : selectBindings(ordinary);
      if (direct.length > 0 || assertedBindings.length === 0) return direct;
      const asserted = mapCallToStub(request, mapNodeToExpressionWithoutAssertion);
      return asserted === undefined ? [] : selectAssertedBindings(asserted);
    };
    return {
      outcome: "ok",
      value: {
        createFileCheck: () => ({
          outcome: "ok",
          value: {
            kind: "syntax",
            createObservers: ({ sourceFile, createAnchor }) => {
              const hits: PieceHit[] = [];
              return {
                readNode: ({ node }) => {
                  const findingBindings = selectFindingBindings(node);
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
        }),
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
