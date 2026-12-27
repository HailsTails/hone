import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type {
  ImportBinding,
  ImportForm,
  ImportSpecifierSite,
  WrittenImport,
} from "../../../../domain/runner/written-import-types.ts";
import { SCRIPT_FILE } from "../../protocol/check-scope/source-scope.ts";
import { MODULE_MOCK_RECEIVERS } from "./pieces/module-mock-call.ts";
import type {
  ExportDeclaration,
  ExportSpecifier,
  Identifier,
  ImportClause,
  ImportDeclaration,
  ImportEqualsDeclaration,
  ImportSpecifier,
  SyntaxApi,
  SyntaxNode,
  SyntaxTree,
  TypeScriptParsePort,
} from "./toolchain/typescript-parse.ts";

export type ReadWrittenImports = (request: {
  readonly file: string;
  readonly text: string;
}) => readonly WrittenImport[];

export type ParseImportSpecifierSites = (request: {
  readonly file: RepoPath;
  readonly text: string;
}) => readonly ImportSpecifierSite[];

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

type WrittenSpecifier = ImportForm & { readonly expression: SyntaxNode };

type CallForm = Extract<WrittenImport["form"], "import-call" | "require-call" | "module-mock">;

const mapElementsToBinding = (
  elements: readonly (ImportSpecifier | ExportSpecifier)[],
): ImportBinding => (elements.every(({ isTypeOnly }) => isTypeOnly) ? "named-types" : "value");

export const mapImportDeclarationToBinding = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly declaration: ImportDeclaration;
}): ImportBinding => {
  const clause = request.declaration.importClause;
  if (clause === undefined) return "value";
  if (clause.isTypeOnly) return "type-only";
  const bindings = clause.namedBindings;
  return clause.name === undefined &&
    bindings !== undefined &&
    request.syntaxApi.isNamedImports(bindings)
    ? mapElementsToBinding(bindings.elements)
    : "value";
};

const mapExportDeclarationToBinding = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly declaration: ExportDeclaration;
}): ImportBinding => {
  const { exportClause, isTypeOnly } = request.declaration;
  if (isTypeOnly) return "type-only";
  return exportClause !== undefined && request.syntaxApi.isNamedExports(exportClause)
    ? mapElementsToBinding(exportClause.elements)
    : "value";
};

const mapCallToForm = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly callee: SyntaxNode;
}): CallForm | undefined => {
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
    const { importClause, moduleSpecifier } = node;
    return importClause === undefined
      ? { form: "side-effect-import", expression: moduleSpecifier }
      : {
          form: "import-from",
          binding: mapImportDeclarationToBinding({ syntaxApi, declaration: node }),
          expression: moduleSpecifier,
        };
  }
  if (syntaxApi.isExportDeclaration(node)) {
    return node.moduleSpecifier === undefined
      ? undefined
      : {
          form: "export-from",
          binding: mapExportDeclarationToBinding({ syntaxApi, declaration: node }),
          expression: node.moduleSpecifier,
        };
  }
  if (
    syntaxApi.isImportEqualsDeclaration(node) &&
    syntaxApi.isExternalModuleReference(node.moduleReference)
  ) {
    return {
      form: "import-equals",
      binding: node.isTypeOnly ? "type-only" : "value",
      expression: node.moduleReference.expression,
    };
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
    : { site: "computed", text: expression.getText(tree), line };
};

export const mapNodeToWrittenImports = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
  readonly node: SyntaxNode;
}): readonly WrittenImport[] => {
  const { syntaxApi, tree } = request;
  const written = mapNodeToSpecifier(request);
  if (written === undefined) return [];
  const { expression, ...form } = written;
  return [
    {
      ...form,
      position: expression.getStart(tree),
      specifier: mapExpressionToSite({ syntaxApi, tree, expression }),
    },
  ];
};

const mapTreeToWrittenImports = (request: {
  readonly parse: TypeScriptParsePort;
  readonly tree: SyntaxTree;
  readonly node: SyntaxNode;
}): readonly WrittenImport[] => [
  ...mapNodeToWrittenImports({
    syntaxApi: request.parse.syntaxApi,
    tree: request.tree,
    node: request.node,
  }),
  ...request.parse
    .children({ node: request.node })
    .flatMap((child) => mapTreeToWrittenImports({ ...request, node: child })),
];

export const createWrittenImportsReader =
  (options: { readonly parse: TypeScriptParsePort }): ReadWrittenImports =>
  ({ file, text }) => {
    if (!SCRIPT_FILE.test(file)) return [];
    const tree = options.parse.parse({ fileName: file, source: text });
    return mapTreeToWrittenImports({ parse: options.parse, tree, node: tree });
  };

export const createImportSpecifierSites = (options: {
  readonly parse: TypeScriptParsePort;
}): ParseImportSpecifierSites => {
  const readWrittenImports = createWrittenImportsReader(options);
  return (request) => readWrittenImports(request).map(({ specifier }) => specifier);
};

type ImportedForm = "value" | "type";

type ImportedName = {
  readonly local: Identifier;
  readonly imported: Identifier;
  readonly form: ImportedForm;
};

const mapImportToForm = (node: ImportClause | ImportEqualsDeclaration): ImportedForm =>
  node.isTypeOnly ? "type" : "value";

const mapBindingsToImportedNames = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly bindings: ImportClause["namedBindings"];
  readonly form: ImportedForm;
}): readonly ImportedName[] => {
  const { syntaxApi, bindings, form } = request;
  if (bindings === undefined) return [];
  if (syntaxApi.isNamespaceImport(bindings)) {
    return [{ local: bindings.name, imported: bindings.name, form }];
  }
  return bindings.elements.map((element) => ({
    local: element.name,
    imported:
      element.propertyName !== undefined && syntaxApi.isIdentifier(element.propertyName)
        ? element.propertyName
        : element.name,
    form: element.isTypeOnly ? "type" : form,
  }));
};

const mapClauseToImportedNames = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly clause: ImportClause;
}): readonly ImportedName[] => {
  const { syntaxApi, clause } = request;
  const form = mapImportToForm(clause);
  const named = mapBindingsToImportedNames({ syntaxApi, bindings: clause.namedBindings, form });
  return clause.name === undefined
    ? named
    : [{ local: clause.name, imported: clause.name, form }, ...named];
};

const mapNodeToAllImportedNames = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): readonly ImportedName[] => {
  const { syntaxApi, node } = request;
  const clause = syntaxApi.isImportDeclaration(node) ? node.importClause : undefined;
  if (clause !== undefined) return mapClauseToImportedNames({ syntaxApi, clause });
  return syntaxApi.isImportEqualsDeclaration(node)
    ? [{ local: node.name, imported: node.name, form: mapImportToForm(node) }]
    : [];
};

export const mapNodeToImportedNames = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly form: ImportedForm;
  readonly naming: "local" | "imported";
}): readonly string[] => {
  const { syntaxApi, node, form, naming } = request;
  return mapNodeToAllImportedNames({ syntaxApi, node })
    .filter((each) => each.form === form)
    .map((each) => each[naming].text);
};
