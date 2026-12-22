import type { ImportSpecifierSite } from "../../../../application/ports/syntax/import-specifier-sites.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { MODULE_MOCK_RECEIVERS } from "./pieces/module-mock-call.ts";
import type {
  ImportDeclaration,
  NamedImportBindings,
  SyntaxApi,
  SyntaxNode,
  SyntaxTree,
  TypeScriptParsePort,
} from "./toolchain/typescript-parse.ts";

export type ParseImportSpecifierSites = (request: {
  readonly file: RepoPath;
  readonly text: string;
}) => readonly ImportSpecifierSite[];

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;

const MOCKING_RECEIVERS: ReadonlySet<string> = new Set(MODULE_MOCK_RECEIVERS);

const MOCKING_METHODS: ReadonlySet<string> = new Set([
  "mock",
  "doMock",
  "unmock",
  "importActual",
  "importMock",
  "requireActual",
]);

const REQUIRE = "require";

const QUOTE_LENGTH = 1;

const mapNodeToImportCall = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): SyntaxNode | undefined =>
  request.syntaxApi.isCallExpression(request.node) &&
  request.node.expression.kind === request.syntaxApi.SyntaxKind.ImportKeyword
    ? request.node
    : undefined;

const mapCallToSpecifier = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = node.expression;
  const [first] = node.arguments;
  if (first !== undefined && mapNodeToImportCall({ syntaxApi, node: first }) !== undefined)
    return undefined;
  const named =
    mapNodeToImportCall(request) !== undefined ||
    (syntaxApi.isIdentifier(callee) && callee.text === REQUIRE) ||
    (syntaxApi.isPropertyAccessExpression(callee) &&
      syntaxApi.isIdentifier(callee.expression) &&
      MOCKING_RECEIVERS.has(callee.expression.text) &&
      MOCKING_METHODS.has(callee.name.text));
  return named ? (first ?? node) : undefined;
};

const mapNodeToSpecifier = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isImportDeclaration(node)) return node.moduleSpecifier;
  if (syntaxApi.isExportDeclaration(node)) return node.moduleSpecifier;
  if (
    syntaxApi.isImportEqualsDeclaration(node) &&
    syntaxApi.isExternalModuleReference(node.moduleReference)
  ) {
    return node.moduleReference.expression;
  }
  if (syntaxApi.isImportTypeNode(node)) {
    return syntaxApi.isLiteralTypeNode(node.argument) ? node.argument.literal : node.argument;
  }
  return mapCallToSpecifier(request);
};

const mapNodeToLine = (request: { readonly tree: SyntaxTree; readonly node: SyntaxNode }): number =>
  request.tree.getLineAndCharacterOfPosition(request.node.getStart(request.tree)).line + 1;

export const mapNodeToImportSpecifierSites = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
  readonly node: SyntaxNode;
}): readonly ImportSpecifierSite[] => {
  const { syntaxApi, tree } = request;
  const specifier = mapNodeToSpecifier(request);
  if (specifier === undefined) return [];
  const line = mapNodeToLine({ tree, node: specifier });
  return syntaxApi.isStringLiteralLike(specifier)
    ? [
        {
          site: "literal",
          text: specifier.text,
          start: specifier.getStart(tree) + QUOTE_LENGTH,
          end: specifier.getEnd() - QUOTE_LENGTH,
          line,
        },
      ]
    : [{ site: "computed", line }];
};

const mapTreeToSites = (request: {
  readonly parse: TypeScriptParsePort;
  readonly tree: SyntaxTree;
  readonly node: SyntaxNode;
}): readonly ImportSpecifierSite[] => [
  ...mapNodeToImportSpecifierSites({
    syntaxApi: request.parse.syntaxApi,
    tree: request.tree,
    node: request.node,
  }),
  ...request.parse
    .children({ node: request.node })
    .flatMap((child) => mapTreeToSites({ ...request, node: child })),
];

export const createImportSpecifierSites =
  (options: { readonly parse: TypeScriptParsePort }): ParseImportSpecifierSites =>
  ({ file, text }) => {
    if (!SCRIPT_FILE.test(file)) return [];
    const tree = options.parse.parse({ fileName: file, source: text });
    return mapTreeToSites({ parse: options.parse, tree, node: tree });
  };

const mapNamedBindingsToNames = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly bindings: NamedImportBindings | undefined;
}): readonly string[] => {
  const { syntaxApi, bindings } = request;
  if (bindings === undefined) return [];
  if (syntaxApi.isNamespaceImport(bindings)) return [bindings.name.text];
  return bindings.elements.filter(({ isTypeOnly }) => !isTypeOnly).map(({ name }) => name.text);
};

const mapImportDeclarationToNames = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: ImportDeclaration;
}): readonly string[] => {
  const clause = request.node.importClause;
  if (clause === undefined || clause.isTypeOnly) return [];
  const named = mapNamedBindingsToNames({
    syntaxApi: request.syntaxApi,
    bindings: clause.namedBindings,
  });
  return clause.name === undefined ? named : [clause.name.text, ...named];
};

export const mapNodeToImportedValueNames = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): readonly string[] => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isImportDeclaration(node)) return mapImportDeclarationToNames({ syntaxApi, node });
  return syntaxApi.isImportEqualsDeclaration(node) && !node.isTypeOnly ? [node.name.text] : [];
};
