import { ASSERTION_OPERAND_EDITIONS } from "../../../../../domain/rule-set/check-options.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapNodeToExpressionWithoutAssertion } from "../../runner/pieces/cast-shape.ts";
import { sourceSnippetOf } from "../../runner/pieces/source-snippet.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";

type SyntaxRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

const HOOKS = new Set(["beforeAll", "beforeEach", "afterEach", "afterAll"]);
const ANSWER_SETTERS = new Set([
  "mockReturnValue",
  "mockReturnValueOnce",
  "mockResolvedValue",
  "mockResolvedValueOnce",
  "mockRejectedValue",
  "mockRejectedValueOnce",
  "mockImplementation",
  "mockImplementationOnce",
  "mockReturnThis",
]);

const enclosingHook = ({ syntaxApi, node }: SyntaxRequest): "hook" | "outside" => {
  if (syntaxApi.isSourceFile(node)) return "outside";
  const parent = node.parent;
  if (
    syntaxApi.isCallExpression(parent) &&
    parent.arguments[0] === node &&
    syntaxApi.isIdentifier(parent.expression) &&
    HOOKS.has(parent.expression.text)
  )
    return "hook";
  return enclosingHook({ syntaxApi, node: parent });
};

const mapNodeToAnswerSetter = (
  { syntaxApi, node }: SyntaxRequest,
  readExpression: (request: SyntaxRequest) => SyntaxNode,
): SyntaxNode | undefined => {
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const member = readExpression({ syntaxApi, node: node.expression });
  if (!syntaxApi.isPropertyAccessExpression(member)) return undefined;
  if (ANSWER_SETTERS.has(member.name.text)) return node;
  const receiver = readExpression({ syntaxApi, node: member.expression });
  return member.name.text === "fn" &&
    syntaxApi.isIdentifier(receiver) &&
    receiver.text === "vi" &&
    node.arguments.length > 0
    ? node
    : undefined;
};

const createAnswerBindingSelection = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly bindings: readonly CheckBinding[];
}) => {
  const { bindings, syntaxApi } = request;
  const asserted = bindings.filter(
    ({ edition }) =>
      mapEditionToReach({ edition, introducedIn: ASSERTION_OPERAND_EDITIONS["hook-answer"] }) ===
      "reached",
  );
  return (node: SyntaxNode) => {
    const candidate = { syntaxApi, node };
    if (mapNodeToAnswerSetter(candidate, ({ node }) => node) !== undefined) return bindings;
    if (asserted.length === 0) return [];
    return mapNodeToAnswerSetter(candidate, mapNodeToExpressionWithoutAssertion) === undefined
      ? []
      : asserted;
  };
};

export const check: WalkerPiece = {
  createCheck: ({ bindings, syntaxApi }) => {
    const selectBindings = createAnswerBindingSelection({ bindings, syntaxApi });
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
                  const findingBindings = selectBindings(node);
                  if (
                    findingBindings.length === 0 ||
                    enclosingHook({ syntaxApi, node: node.parent }) !== "hook"
                  )
                    return;
                  const anchor = createAnchor({ position: node.getStart(sourceFile) });
                  const snippet = sourceSnippetOf(node.getText(sourceFile));
                  hits.push(
                    ...findingBindings.map(({ address }) => ({ check: address, anchor, snippet })),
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
