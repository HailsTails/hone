import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { MODULE_MOCK_RECEIVERS } from "../../runner/pieces/module-mock-call.ts";
import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import type { FollowedValue } from "./earlier-values.ts";
import { mapNodeToInnerExpression } from "./inner-expression.ts";
import { CALLED, COMPUTED_MEMBER, type MemberPath } from "./member-path.ts";

export type OwnImports = {
  readonly syntaxApi: SyntaxApi;
  readonly findOwnFile: (request: { readonly specifier: string }) => RepoPath | undefined;
};

type ImportedValue = {
  readonly exported: MemberPath;
  readonly specifier: SyntaxNode;
};

type SyntaxRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

const DEFAULT_EXPORT = "default";

const MOCKING_RECEIVERS: ReadonlySet<string> = new Set(MODULE_MOCK_RECEIVERS);

const UNMOCKED_LOADERS: ReadonlySet<string> = new Set(["importActual", "requireActual"]);

const LIST_POSITION = /^\d+$/u;

const mapMemberToKind = (member: string): "position" | "name" =>
  member === COMPUTED_MEMBER || LIST_POSITION.test(member) ? "position" : "name";

const mapMembersToCalledPath = (members: MemberPath): MemberPath => {
  const named = members.slice(0, members.findLastIndex((member) => member !== CALLED) + 1);
  const firstCall = named.indexOf(CALLED);
  const path =
    firstCall === -1
      ? named
      : [...named.slice(0, firstCall), ...named.slice(named.lastIndexOf(CALLED) + 1)];
  return path.filter(
    (member, position) => position === path.length - 1 || mapMemberToKind(member) === "name",
  );
};

const createOwnOperation = (request: {
  readonly file: RepoPath;
  readonly members: MemberPath;
}): string => [request.file, mapMembersToCalledPath(request.members).join(".")].join(" ");

const findImportDeclaration = (request: SyntaxRequest): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isImportDeclaration(node)) return node;
  return syntaxApi.isSourceFile(node)
    ? undefined
    : findImportDeclaration({ syntaxApi, node: node.parent });
};

const findExported = (request: SyntaxRequest): MemberPath | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isNamespaceImport(node)) return [];
  if (syntaxApi.isImportSpecifier(node)) return [(node.propertyName ?? node.name).text];
  return syntaxApi.isImportClause(node) && node.name !== undefined ? [DEFAULT_EXPORT] : undefined;
};

const findImported = (request: SyntaxRequest): ImportedValue | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isImportEqualsDeclaration(node)) {
    return syntaxApi.isExternalModuleReference(node.moduleReference)
      ? { exported: [], specifier: node.moduleReference.expression }
      : undefined;
  }
  const exported = findExported(request);
  if (exported === undefined) return undefined;
  const declaration = findImportDeclaration(request);
  return declaration !== undefined && syntaxApi.isImportDeclaration(declaration)
    ? { exported, specifier: declaration.moduleSpecifier }
    : undefined;
};

const mapCalleeToEffect = (request: SyntaxRequest): "loads" | "other" => {
  const { syntaxApi, node } = request;
  if (node.kind === syntaxApi.SyntaxKind.ImportKeyword) return "loads";
  if (syntaxApi.isIdentifier(node)) return node.text === "require" ? "loads" : "other";
  return syntaxApi.isPropertyAccessExpression(node) &&
    syntaxApi.isIdentifier(node.expression) &&
    MOCKING_RECEIVERS.has(node.expression.text) &&
    UNMOCKED_LOADERS.has(node.name.text)
    ? "loads"
    : "other";
};

const findLoaded = (request: SyntaxRequest): ImportedValue | undefined => {
  const { syntaxApi } = request;
  const node = mapNodeToInnerExpression(request);
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const [specifier] = node.arguments;
  return mapCalleeToEffect({ syntaxApi, node: node.expression }) === "loads" &&
    specifier !== undefined &&
    syntaxApi.isStringLiteralLike(specifier)
    ? { exported: [], specifier }
    : undefined;
};

export const mapValueToOwnOperation = (
  request: OwnImports & { readonly traced: FollowedValue },
): string | undefined => {
  const { syntaxApi, traced } = request;
  const { node, members } = traced;
  const imported = findImported({ syntaxApi, node }) ?? findLoaded({ syntaxApi, node });
  if (imported === undefined || !syntaxApi.isStringLiteralLike(imported.specifier)) {
    return undefined;
  }
  const file = request.findOwnFile({ specifier: imported.specifier.text });
  return file === undefined
    ? undefined
    : createOwnOperation({ file, members: [...imported.exported, ...members] });
};
