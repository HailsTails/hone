import { mapCallToKind } from "../../runner/pieces/test-calls.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import { mapNodeToInnerExpression } from "./inner-expression.ts";
import { mapNodeToCallable, type ReadDeclarations } from "./value-sources.ts";

type TableRequest = {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly readDeclarations: ReadDeclarations;
};

const TABLE_MEMBERS: ReadonlySet<string> = new Set(["each", "for"]);

const ROWS_OF_AN_UNREAD_TABLE = 1;

const mapNodeToTableMember = (
  request: Pick<TableRequest, "syntaxApi" | "node">,
): "table" | "other" => {
  const { syntaxApi, node } = request;
  return syntaxApi.isPropertyAccessExpression(node) && TABLE_MEMBERS.has(node.name.text)
    ? "table"
    : "other";
};

const countTemplateRows = (request: Pick<TableRequest, "syntaxApi" | "node">): number => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isTemplateExpression(node)) return 0;
  const columns = node.head.text.trim().split("|").length;
  return Math.ceil(node.templateSpans.length / columns);
};

const countArrayRows = (
  request: TableRequest & { readonly followed: ReadonlySet<SyntaxNode> },
): number => {
  const { syntaxApi, readDeclarations, followed } = request;
  const table = mapNodeToInnerExpression(request);
  if (syntaxApi.isArrayLiteralExpression(table)) {
    return table.elements.reduce(
      (rows, element) =>
        rows +
        (syntaxApi.isSpreadElement(element)
          ? countArrayRows({ ...request, node: element.expression })
          : 1),
      0,
    );
  }
  if (!syntaxApi.isIdentifier(table)) return ROWS_OF_AN_UNREAD_TABLE;
  const [declaration] = readDeclarations(table);
  return declaration !== undefined &&
    !followed.has(declaration) &&
    syntaxApi.isVariableDeclaration(declaration) &&
    declaration.initializer !== undefined
    ? Math.max(
        countArrayRows({
          ...request,
          node: declaration.initializer,
          followed: new Set([...followed, declaration]),
        }),
        ROWS_OF_AN_UNREAD_TABLE,
      )
    : ROWS_OF_AN_UNREAD_TABLE;
};

const countRegisteredRows = (request: TableRequest): number => {
  const { syntaxApi } = request;
  const callee = mapNodeToInnerExpression(request);
  if (
    syntaxApi.isTaggedTemplateExpression(callee) &&
    mapNodeToTableMember({ syntaxApi, node: callee.tag }) === "table"
  ) {
    return countTemplateRows({ syntaxApi, node: callee.template });
  }
  if (
    !syntaxApi.isCallExpression(callee) ||
    mapNodeToTableMember({ syntaxApi, node: callee.expression }) === "other"
  ) {
    return 1;
  }
  const [table] = callee.arguments;
  return table === undefined
    ? ROWS_OF_AN_UNREAD_TABLE
    : countArrayRows({ ...request, node: table, followed: new Set() });
};

type ArgumentRole = "case-body" | "text" | "options" | "unread";

const mapArgumentToRole = (
  request: TableRequest & { readonly followed: ReadonlySet<SyntaxNode> },
): ArgumentRole => {
  const { syntaxApi, readDeclarations, followed } = request;
  const argument = mapNodeToInnerExpression(request);
  if (mapNodeToCallable({ syntaxApi, node: argument }) === "callable") return "case-body";
  if (syntaxApi.isStringLiteralLike(argument) || syntaxApi.isTemplateExpression(argument)) {
    return "text";
  }
  if (syntaxApi.isNumericLiteral(argument) || syntaxApi.isObjectLiteralExpression(argument)) {
    return "options";
  }
  if (syntaxApi.isBinaryExpression(argument)) {
    const roles = [argument.left, argument.right].map((node) =>
      mapArgumentToRole({ ...request, node }),
    );
    return argument.operatorToken.kind === syntaxApi.SyntaxKind.PlusToken && roles.includes("text")
      ? "text"
      : "unread";
  }
  if (!syntaxApi.isIdentifier(argument)) return "unread";
  const [declaration] = readDeclarations(argument);
  return declaration === undefined || followed.has(declaration)
    ? "unread"
    : mapArgumentToRole({
        ...request,
        node:
          syntaxApi.isVariableDeclaration(declaration) && declaration.initializer !== undefined
            ? declaration.initializer
            : declaration,
        followed: new Set([...followed, declaration]),
      });
};

const mapFirstArgumentToMeaning = (
  request: Pick<TableRequest, "syntaxApi" | "node"> & {
    readonly first: ArgumentRole | undefined;
  },
): "title" | "condition" => {
  const { syntaxApi, node, first } = request;
  return first !== "text" &&
    syntaxApi.isCallExpression(node) &&
    syntaxApi.isPropertyAccessExpression(node.expression) &&
    mapCallToKind(request) === "skipped-test"
    ? "condition"
    : "title";
};

export const mapNodeToCaseCount = (request: TableRequest): number => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return 0;
  const kind = mapCallToKind(request);
  if (kind !== "test" && kind !== "skipped-test") return 0;
  const [first, ...others] = node.arguments.map((argument) =>
    mapArgumentToRole({ ...request, node: argument, followed: new Set() }),
  );
  const hasBody =
    others.includes("case-body") ||
    (others.includes("unread") && mapFirstArgumentToMeaning({ ...request, first }) === "title");
  return hasBody ? countRegisteredRows({ ...request, node: node.expression }) : 0;
};
