import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { testFileEligibility } from "../../runner/pieces/source-scope.ts";
import { sourceSnippetAt } from "../../runner/pieces/source-snippet.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

const JEST_FACTORY_EDITION: WrittenEdition = "2";

const createFactoryBindings = (
  bindings: readonly CheckBinding[],
): ReadonlyMap<string, readonly CheckBinding[]> =>
  new Map([
    ["vi", bindings],
    [
      "jest",
      bindings.filter(
        ({ edition }) =>
          mapEditionToReach({ edition, introducedIn: JEST_FACTORY_EDITION }) === "reached",
      ),
    ],
  ]);

export const check: WalkerPiece = {
  createCheck: ({ bindings, repository, syntaxApi }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => {
        if (testFileEligibility({ file, testFiles: repository.testFiles }) === "skipped") {
          return { outcome: "ok", value: { kind: "skipped" } };
        }
        const factoryBindings = createFactoryBindings(bindings);
        return {
          outcome: "ok",
          value: {
            kind: "syntax",
            createObservers: ({ sourceFile, createAnchor }) => {
              const hits: PieceHit[] = [];
              const selectBindings = (request: {
                readonly name: string;
                readonly receiver: SyntaxNode;
                readonly argumentCount: number;
              }) => {
                if (request.name === "mockImplementation") return bindings;
                if (
                  request.name !== "fn" ||
                  request.argumentCount === 0 ||
                  !syntaxApi.isIdentifier(request.receiver)
                )
                  return [];
                return factoryBindings.get(request.receiver.text) ?? [];
              };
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
                    ...findingBindings.map((binding) => ({
                      check: binding.address,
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
  }),
};
