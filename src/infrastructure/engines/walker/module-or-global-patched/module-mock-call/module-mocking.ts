import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { ASSERTION_OPERAND_EDITIONS } from "../../../../../domain/rule-set/check-options.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapNodeToExpressionWithoutAssertion } from "../../runner/pieces/cast-shape.ts";
import {
  mapNodeToModuleMock,
  mapNodeToModuleMockThroughAssertion,
} from "../../runner/pieces/module-mock-call.ts";
import { sourceSnippetAt } from "../../runner/pieces/source-snippet.ts";
import type { PieceHit, SourceObservers, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode, SyntaxTree } from "../../runner/toolchain/typescript-parse.ts";

type SyntaxRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

const GLOBAL_PATCH_EDITION: WrittenEdition = "2";
const JEST_MODULE_MOCK_EDITION: WrittenEdition = "3";
const VITEST_GLOBAL_STUBS = new Set(["stubGlobal", "stubEnv"]);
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

type ReadExpression = (request: SyntaxRequest) => SyntaxNode;

const mapNodeToEnvironment = (
  { syntaxApi, node }: SyntaxRequest,
  readExpression: ReadExpression,
): SyntaxNode | undefined => {
  const member = memberOf({ syntaxApi, node: readExpression({ syntaxApi, node }) });
  if (member?.name !== "env") return undefined;
  const receiver = readExpression({ syntaxApi, node: member.receiver });
  return syntaxApi.isIdentifier(receiver) && receiver.text === "process" ? node : undefined;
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

const mapNodeToGlobalPatch = (
  request: SyntaxRequest,
  readExpression: ReadExpression,
): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isCallExpression(node)) {
    const callee = readExpression({ syntaxApi, node: node.expression });
    const member = memberOf({ syntaxApi, node: callee });
    if (member === undefined || !VITEST_GLOBAL_STUBS.has(member.name)) return undefined;
    const receiver = readExpression({ syntaxApi, node: member.receiver });
    return syntaxApi.isIdentifier(receiver) && receiver.text === "vi" ? node : undefined;
  }
  const written = writtenTarget(request);
  if (written === undefined) return undefined;
  if (mapNodeToEnvironment({ syntaxApi, node: written }, readExpression) !== undefined) return node;
  const target = readExpression({ syntaxApi, node: written });
  if (!syntaxApi.isPropertyAccessExpression(target) && !syntaxApi.isElementAccessExpression(target))
    return undefined;
  return mapNodeToEnvironment({ syntaxApi, node: target.expression }, readExpression) === undefined
    ? undefined
    : node;
};

const createDirectPatchSelection = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly syntaxApi: SyntaxApi;
}) => {
  const { bindings, syntaxApi } = request;
  const globalPatches = bindings.filter(
    ({ edition }) =>
      mapEditionToReach({ edition, introducedIn: GLOBAL_PATCH_EDITION }) === "reached",
  );
  const jestMocks = bindings.filter(
    ({ edition }) =>
      mapEditionToReach({ edition, introducedIn: JEST_MODULE_MOCK_EDITION }) === "reached",
  );
  return (node: SyntaxNode): readonly CheckBinding[] => {
    const candidate = { syntaxApi, node };
    if (mapNodeToModuleMock({ ...candidate, receiver: "vi" }) !== undefined) return bindings;
    if (
      jestMocks.length > 0 &&
      mapNodeToModuleMock({ ...candidate, receiver: "jest" }) !== undefined
    )
      return jestMocks;
    return globalPatches.length > 0 &&
      mapNodeToGlobalPatch(candidate, ({ node }) => node) !== undefined
      ? globalPatches
      : [];
  };
};

const createPatchSelection = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly syntaxApi: SyntaxApi;
}) => {
  const { bindings, syntaxApi } = request;
  const selectDirect = createDirectPatchSelection(request);
  const asserted = bindings.filter(
    ({ edition }) =>
      mapEditionToReach({
        edition,
        introducedIn: ASSERTION_OPERAND_EDITIONS["module-mock-call"],
      }) === "reached",
  );
  return (node: SyntaxNode): readonly CheckBinding[] => {
    const direct = selectDirect(node);
    if (direct.length > 0 || asserted.length === 0) return direct;
    const candidate = { syntaxApi, node };
    return mapNodeToModuleMockThroughAssertion({ ...candidate, receiver: "vi" }) !== undefined ||
      mapNodeToModuleMockThroughAssertion({ ...candidate, receiver: "jest" }) !== undefined ||
      mapNodeToGlobalPatch(candidate, mapNodeToExpressionWithoutAssertion) !== undefined
      ? asserted
      : [];
  };
};

const createPatchObservers = (request: {
  readonly sourceFile: SyntaxTree;
  readonly createAnchor: (request: { readonly position: number }) => Anchor;
  readonly selectBindings: (node: SyntaxNode) => readonly CheckBinding[];
}): SourceObservers => {
  const { sourceFile, createAnchor, selectBindings } = request;
  const hits: PieceHit[] = [];
  return {
    readNode: ({ node }) => {
      const findings = selectBindings(node);
      if (findings.length === 0) return;
      const position = node.getStart(sourceFile);
      const anchor = createAnchor({ position });
      const snippet = sourceSnippetAt({ source: sourceFile.text, position });
      hits.push(...findings.map(({ address }) => ({ check: address, anchor, snippet })));
    },
    readHits: () => hits,
  };
};

export const check: WalkerPiece = {
  createCheck: ({ bindings, syntaxApi }) => {
    const selectBindings = createPatchSelection({ bindings, syntaxApi });
    return {
      outcome: "ok",
      value: {
        createFileCheck: () => ({
          outcome: "ok",
          value:
            bindings.length === 0
              ? { kind: "skipped" }
              : {
                  kind: "syntax",
                  createObservers: (request) =>
                    createPatchObservers({ ...request, selectBindings }),
                },
        }),
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
