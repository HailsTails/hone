import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import { mapNodeToModuleMock } from "../../runner/pieces/module-mock-call.ts";
import { testFileEligibility } from "../../runner/pieces/source-scope.ts";
import { sourceSnippetAt } from "../../runner/pieces/source-snippet.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

type SyntaxRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

const GLOBAL_PATCH_EDITION: WrittenEdition = "2";
const JEST_MODULE_MOCK_EDITION: WrittenEdition = "3";
const VITEST_GLOBAL_STUBS = new Set(["stubGlobal", "stubEnv"]);
const JEST_MODULE_MOCKS = new Set(["mock", "doMock", "unstable_mockModule"]);

const mapNodeToJestModuleMock = ({ syntaxApi, node }: SyntaxRequest): SyntaxNode | undefined => {
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = node.expression;
  return syntaxApi.isPropertyAccessExpression(callee) &&
    JEST_MODULE_MOCKS.has(callee.name.text) &&
    syntaxApi.isIdentifier(callee.expression) &&
    callee.expression.text === "jest"
    ? node
    : undefined;
};

const memberOf = ({
  syntaxApi,
  node,
}: SyntaxRequest): { readonly receiver: SyntaxNode; readonly name: string } | undefined => {
  if (syntaxApi.isPropertyAccessExpression(node))
    return { receiver: node.expression, name: node.name.text };
  if (
    syntaxApi.isElementAccessExpression(node) &&
    syntaxApi.isStringLiteralLike(node.argumentExpression)
  ) {
    return { receiver: node.expression, name: node.argumentExpression.text };
  }
  return undefined;
};

const environmentOf = ({ syntaxApi, node }: SyntaxRequest): SyntaxNode | undefined => {
  const member = memberOf({ syntaxApi, node });
  if (
    member?.name !== "env" ||
    !syntaxApi.isIdentifier(member.receiver) ||
    member.receiver.text !== "process"
  )
    return undefined;
  return node;
};

const writtenTarget = ({ syntaxApi, node }: SyntaxRequest): SyntaxNode | undefined => {
  const kind = syntaxApi.SyntaxKind;
  if (
    syntaxApi.isBinaryExpression(node) &&
    node.operatorToken.kind >= kind.FirstAssignment &&
    node.operatorToken.kind <= kind.LastAssignment
  )
    return node.left;
  if (syntaxApi.isDeleteExpression(node)) return node.expression;
  if (
    (syntaxApi.isPrefixUnaryExpression(node) || syntaxApi.isPostfixUnaryExpression(node)) &&
    (node.operator === kind.PlusPlusToken || node.operator === kind.MinusMinusToken)
  )
    return node.operand;
  return undefined;
};

const globalPatchOf = (request: SyntaxRequest): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isCallExpression(node)) {
    const member = memberOf({ syntaxApi, node: node.expression });
    return member !== undefined &&
      VITEST_GLOBAL_STUBS.has(member.name) &&
      syntaxApi.isIdentifier(member.receiver) &&
      member.receiver.text === "vi"
      ? node
      : undefined;
  }
  const target = writtenTarget(request);
  if (target === undefined) return undefined;
  if (environmentOf({ syntaxApi, node: target }) !== undefined) return node;
  if (!syntaxApi.isPropertyAccessExpression(target) && !syntaxApi.isElementAccessExpression(target))
    return undefined;
  return environmentOf({ syntaxApi, node: target.expression }) === undefined ? undefined : node;
};

export const check: WalkerPiece = {
  createCheck: ({ bindings, repository, syntaxApi }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => {
        if (
          testFileEligibility({ file, testFiles: repository.testFiles }) === "skipped" ||
          bindings.length === 0
        ) {
          return { outcome: "ok", value: { kind: "skipped" } };
        }
        const globalPatchBindings = bindings.filter(
          ({ edition }) =>
            mapEditionToReach({ edition, introducedIn: GLOBAL_PATCH_EDITION }) === "reached",
        );
        const jestModuleMockBindings = bindings.filter(
          ({ edition }) =>
            mapEditionToReach({ edition, introducedIn: JEST_MODULE_MOCK_EDITION }) === "reached",
        );
        return {
          outcome: "ok",
          value: {
            kind: "syntax",
            createObservers: ({ sourceFile, createAnchor }) => {
              const hits: PieceHit[] = [];
              const selectBindings = (node: SyntaxNode) => {
                const request = { syntaxApi, node };
                if (mapNodeToModuleMock(request) !== undefined) return bindings;
                if (
                  jestModuleMockBindings.length > 0 &&
                  mapNodeToJestModuleMock(request) !== undefined
                )
                  return jestModuleMockBindings;
                if (globalPatchBindings.length > 0 && globalPatchOf(request) !== undefined)
                  return globalPatchBindings;
                return [];
              };
              return {
                readNode: ({ node }) => {
                  const findingBindings = selectBindings(node);
                  if (findingBindings.length === 0) return;
                  const position = node.getStart(sourceFile);
                  const anchor = createAnchor({ position });
                  const snippet = sourceSnippetAt({ source: sourceFile.text, position });
                  hits.push(
                    ...findingBindings.map(({ address }) => ({ check: address, anchor, snippet })),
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
