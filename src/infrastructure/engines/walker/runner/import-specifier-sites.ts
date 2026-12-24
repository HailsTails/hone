import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type {
  ImportForm,
  ImportSpecifierSite,
  WrittenImport,
} from "../../../../domain/runner/written-import-types.ts";
import { MODULE_MOCK_RECEIVERS } from "./pieces/module-mock-call.ts";
import type {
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

type WrittenSpecifier = { readonly form: ImportForm; readonly expression: SyntaxNode };

const mapCallToForm = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly callee: SyntaxNode;
}): ImportForm | undefined => {
  const { syntaxApi, callee } = request;
  if (callee.kind === syntaxApi.SyntaxKind.ImportKeyword) return "import-call";
  if (syntaxApi.isIdentifier(callee)) return callee.text === REQUIRE ? "require-call" : undefined;
  return syntaxApi.isPropertyAccessExpression(callee) &&
    syntaxApi.isIdentifier(callee.expression) &&
    MOCKING_RECEIVERS.has(callee.expression.text) &&
    MOCKING_METHODS.has(callee.name.text)
    ? "module-mock"
    : undefined;
};

const mapCallToSpecifier = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): WrittenSpecifier | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const form = mapCallToForm({ syntaxApi, callee: node.expression });
  if (form === undefined) return undefined;
  const [first] = node.arguments;
  if (first === undefined) return { form, expression: node };
  return syntaxApi.isCallExpression(first) &&
    first.expression.kind === syntaxApi.SyntaxKind.ImportKeyword
    ? undefined
    : { form, expression: first };
};

const mapNodeToSpecifier = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): WrittenSpecifier | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isImportDeclaration(node)) {
    return {
      form: node.importClause === undefined ? "side-effect-import" : "import-from",
      expression: node.moduleSpecifier,
    };
  }
  if (syntaxApi.isExportDeclaration(node)) {
    return node.moduleSpecifier === undefined
      ? undefined
      : { form: "export-from", expression: node.moduleSpecifier };
  }
  if (
    syntaxApi.isImportEqualsDeclaration(node) &&
    syntaxApi.isExternalModuleReference(node.moduleReference)
  ) {
    return { form: "import-equals", expression: node.moduleReference.expression };
  }
  if (syntaxApi.isImportTypeNode(node)) {
    return {
      form: "import-type",
      expression: syntaxApi.isLiteralTypeNode(node.argument)
        ? node.argument.literal
        : node.argument,
    };
  }
  return mapCallToSpecifier(request);
};

const mapExpressionToSite = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
  readonly expression: SyntaxNode;
}): ImportSpecifierSite => {
  const { syntaxApi, tree, expression } = request;
  const line = tree.getLineAndCharacterOfPosition(expression.getStart(tree)).line + 1;
  return syntaxApi.isStringLiteralLike(expression)
    ? {
        site: "literal",
        text: expression.text,
        start: expression.getStart(tree) + QUOTE_LENGTH,
        end: expression.getEnd() - QUOTE_LENGTH,
        line,
      }
    : { site: "computed", line };
};

export const mapNodeToWrittenImports = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
  readonly node: SyntaxNode;
}): readonly WrittenImport[] => {
  const { syntaxApi, tree } = request;
  const written = mapNodeToSpecifier(request);
  if (written === undefined) return [];
  const { form, expression } = written;
  return [
    {
      form,
      position: expression.getStart(tree),
      specifier: mapExpressionToSite({ syntaxApi, tree, expression }),
    },
  ];
};

const mapTreeToSites = (request: {
  readonly parse: TypeScriptParsePort;
  readonly tree: SyntaxTree;
  readonly node: SyntaxNode;
}): readonly ImportSpecifierSite[] => [
  ...mapNodeToWrittenImports({
    syntaxApi: request.parse.syntaxApi,
    tree: request.tree,
    node: request.node,
  }).map(({ specifier }) => specifier),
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
