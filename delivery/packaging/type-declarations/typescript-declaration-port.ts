import { compareCodeUnits } from "../../../src/domain/code-unit-order.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { RunnerFailures } from "../../../src/domain/runner/runner-failure.ts";
import { mapImportDeclarationToBinding } from "../../../src/infrastructure/engines/walker/runner/import-specifier-sites.ts";
import type {
  CompilerOptions,
  CustomTransformers,
  Diagnostic,
  ExportAssignment,
  ExportDeclaration,
  Identifier,
  ImportDeclaration,
  Statement,
  SyntaxApi,
  SyntaxNode,
  TypeScriptParsePort,
} from "../../../src/infrastructure/engines/walker/runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import type {
  DeclarationDiagnostic,
  DeclarationFailure,
  DeclarationRefusal,
  ModuleNamed,
} from "./declaration-failure.ts";
import {
  type DeclarationEmit,
  type DeclarationPort,
  type EmittedDeclaration,
  mapSourceToDeclarationPath,
} from "./package-declarations.ts";

type DeclarationTransformerFactory = NonNullable<CustomTransformers["afterDeclarations"]>[number];
type ParsePortLoader = (request: {
  readonly installRoot: string;
}) => Promise<Result<TypeScriptParsePort, RunnerFailures>>;

type Emitted = Result<DeclarationEmit, DeclarationFailure>;

const PROJECT_CONFIG = "tsconfig.json";

const SOURCE_SPECIFIER = /^(\.\.?\/.*)\.ts$/;

const DECLARATION_FILE = /\.d\.ts$/;

const repositoryRootOf = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly sourceRoot: string;
}): string => `${request.syntaxApi.sys.resolvePath(request.sourceRoot).replaceAll("\\", "/")}/`;

const repositoryPathOf = (request: { readonly root: string; readonly fileName: string }): string =>
  request.fileName.replaceAll("\\", "/").replace(request.root, "");

const publishedSpecifier = (request: { readonly specifier: string }): string =>
  request.specifier.replace(SOURCE_SPECIFIER, "$1.js");

type StatementPublication =
  | { readonly kind: "kept"; readonly statement: Statement }
  | { readonly kind: "dropped" }
  | { readonly kind: "refused"; readonly refusal: DeclarationRefusal };

type FileBindings = {
  readonly types: ReadonlySet<string>;
  readonly privateValues: ReadonlySet<string>;
};

export type DeclarationRole = "entry" | "internal";

type StatementRequest = { readonly syntaxApi: SyntaxApi; readonly statement: Statement };

type PublicationRequest = StatementRequest & {
  readonly bindings: FileBindings;
  readonly role: DeclarationRole;
};

const createRefusal = (refusal: DeclarationRefusal): StatementPublication => ({
  kind: "refused",
  refusal,
});

const mapSpecifierToModule = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly specifier: SyntaxNode;
}): ModuleNamed =>
  request.syntaxApi.isStringLiteral(request.specifier)
    ? { kind: "specifier", specifier: request.specifier.text }
    : { kind: "unnamed" };

const visibilityOf = (request: StatementRequest): "exported" | "local" =>
  request.syntaxApi.canHaveModifiers(request.statement) &&
  (request.syntaxApi.getModifiers(request.statement) ?? []).some(
    (modifier) => modifier.kind === request.syntaxApi.SyntaxKind.ExportKeyword,
  )
    ? "exported"
    : "local";

const valueDeclarationNames = (request: StatementRequest): readonly string[] => {
  const syntaxApi = request.syntaxApi;
  const statement = request.statement;
  if (syntaxApi.isVariableStatement(statement)) {
    return statement.declarationList.declarations.flatMap((declaration) =>
      syntaxApi.isIdentifier(declaration.name) ? [declaration.name.text] : [],
    );
  }
  if (
    syntaxApi.isFunctionDeclaration(statement) ||
    syntaxApi.isClassDeclaration(statement) ||
    syntaxApi.isEnumDeclaration(statement)
  ) {
    return statement.name === undefined ? [] : [statement.name.text];
  }
  return [];
};

const natureOf = (request: StatementRequest): "value" | "other" =>
  request.syntaxApi.isVariableStatement(request.statement) ||
  request.syntaxApi.isFunctionDeclaration(request.statement) ||
  request.syntaxApi.isClassDeclaration(request.statement) ||
  request.syntaxApi.isEnumDeclaration(request.statement)
    ? "value"
    : "other";

const mapImportToPublishedBinding = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly declaration: ImportDeclaration;
}): "type-only" | "value" =>
  mapImportDeclarationToBinding(request) === "value" ? "value" : "type-only";

type ImportRequest = {
  readonly syntaxApi: SyntaxApi;
  readonly imported: ImportDeclaration;
};

const readBoundNames = (request: ImportRequest): readonly string[] => {
  const bindings = request.imported.importClause?.namedBindings;
  if (bindings === undefined) return [];
  if (!request.syntaxApi.isNamedImports(bindings)) return [bindings.name.text];
  return bindings.elements.map((element) => element.name.text);
};

const readImportedNames = (request: ImportRequest): readonly string[] => {
  const defaultName = request.imported.importClause?.name;
  return [...(defaultName === undefined ? [] : [defaultName.text]), ...readBoundNames(request)];
};

const typeNamesOf = (request: StatementRequest): readonly string[] => {
  const syntaxApi = request.syntaxApi;
  const statement = request.statement;
  if (syntaxApi.isTypeAliasDeclaration(statement) || syntaxApi.isInterfaceDeclaration(statement)) {
    return [statement.name.text];
  }
  return syntaxApi.isImportDeclaration(statement) &&
    mapImportToPublishedBinding({ syntaxApi, declaration: statement }) === "type-only"
    ? readImportedNames({ syntaxApi, imported: statement })
    : [];
};

const bindingsIn = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly statements: readonly Statement[];
}): FileBindings => ({
  types: new Set(
    request.statements.flatMap((statement) =>
      typeNamesOf({ syntaxApi: request.syntaxApi, statement }),
    ),
  ),
  privateValues: new Set(
    request.statements
      .filter((statement) => visibilityOf({ syntaxApi: request.syntaxApi, statement }) === "local")
      .flatMap((statement) => valueDeclarationNames({ syntaxApi: request.syntaxApi, statement })),
  ),
});

const mapLocalExportToPublication = (
  request: PublicationRequest & { readonly exported: ExportDeclaration },
): StatementPublication => {
  const syntaxApi = request.syntaxApi;
  const clause = request.exported.exportClause;
  if (clause === undefined || !syntaxApi.isNamedExports(clause)) {
    return createRefusal({
      kind: "statement-unpublishable",
      syntaxKind: request.exported.kind,
    });
  }
  const localName = (element: (typeof clause.elements)[number]): string =>
    (element.propertyName ?? element.name).text;
  const unknown = clause.elements.find(
    (element) =>
      !element.isTypeOnly &&
      !request.bindings.types.has(localName(element)) &&
      !request.bindings.privateValues.has(localName(element)),
  );
  if (unknown !== undefined) {
    return createRefusal({ kind: "value-exported", name: localName(unknown) });
  }
  const typeElements = clause.elements.filter(
    (element) => element.isTypeOnly || request.bindings.types.has(localName(element)),
  );
  if (typeElements.length === clause.elements.length) {
    return { kind: "kept", statement: request.statement };
  }
  return typeElements.length === 0
    ? { kind: "dropped" }
    : {
        kind: "kept",
        statement: syntaxApi.factory.updateExportDeclaration(
          request.exported,
          request.exported.modifiers,
          false,
          syntaxApi.factory.updateNamedExports(clause, typeElements),
          undefined,
          request.exported.attributes,
        ),
      };
};

const mapExportDeclarationToPublication = (
  request: PublicationRequest & { readonly exported: ExportDeclaration },
): StatementPublication => {
  if (request.exported.isTypeOnly) {
    return { kind: "kept", statement: request.statement };
  }
  const specifier = request.exported.moduleSpecifier;
  if (specifier !== undefined) {
    return createRefusal({
      kind: "value-re-exported",
      from: mapSpecifierToModule({ syntaxApi: request.syntaxApi, specifier }),
    });
  }
  return mapLocalExportToPublication(request);
};

const mapOtherStatementToPublication = (request: StatementRequest): StatementPublication => {
  const syntaxApi = request.syntaxApi;
  const statement = request.statement;
  if (syntaxApi.isModuleDeclaration(statement)) {
    return createRefusal({ kind: "module-declared", name: statement.name.text });
  }
  if (syntaxApi.isImportEqualsDeclaration(statement)) {
    return createRefusal({ kind: "import-equals", name: statement.name.text });
  }
  if (syntaxApi.isNamespaceExportDeclaration(statement)) {
    return createRefusal({ kind: "namespace-exported", name: statement.name.text });
  }
  return createRefusal({ kind: "statement-unpublishable", syntaxKind: statement.kind });
};

const exportAssignmentPublication = (
  request: PublicationRequest & { readonly assigned: ExportAssignment },
): StatementPublication => {
  const { syntaxApi, assigned } = request;
  const namesPrivateValue =
    assigned.isExportEquals !== true &&
    syntaxApi.isIdentifier(assigned.expression) &&
    request.bindings.privateValues.has(assigned.expression.text);
  return request.role === "entry" && namesPrivateValue
    ? { kind: "kept", statement: assigned }
    : { kind: "dropped" };
};

const mapStatementToPublication = (request: PublicationRequest): StatementPublication => {
  const syntaxApi = request.syntaxApi;
  const statement = request.statement;
  if (syntaxApi.isExportDeclaration(statement)) {
    return mapExportDeclarationToPublication({ ...request, exported: statement });
  }
  if (syntaxApi.isImportDeclaration(statement)) {
    return mapImportToPublishedBinding({ syntaxApi, declaration: statement }) === "type-only"
      ? { kind: "kept", statement }
      : createRefusal({
          kind: "value-imported",
          from: mapSpecifierToModule({ syntaxApi, specifier: statement.moduleSpecifier }),
        });
  }
  if (syntaxApi.isTypeAliasDeclaration(statement) || syntaxApi.isInterfaceDeclaration(statement)) {
    return { kind: "kept", statement };
  }
  if (natureOf(request) === "value") {
    return visibilityOf(request) === "exported" && request.role === "internal"
      ? { kind: "dropped" }
      : { kind: "kept", statement };
  }
  if (syntaxApi.isExportAssignment(statement)) {
    return exportAssignmentPublication({ ...request, assigned: statement });
  }
  return mapOtherStatementToPublication(request);
};
const findNamedBinding = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly binding: SyntaxNode;
  readonly name: string;
}): Identifier | undefined => {
  const { syntaxApi, binding, name } = request;
  if (syntaxApi.isIdentifier(binding)) return binding.text === name ? binding : undefined;
  if (syntaxApi.isBindingElement(binding))
    return findNamedBinding({ ...request, binding: binding.name });
  if (syntaxApi.isArrayBindingPattern(binding) || syntaxApi.isObjectBindingPattern(binding))
    return syntaxApi.forEachChild(binding, (child) =>
      findNamedBinding({ ...request, binding: child }),
    );
  return undefined;
};

const findParameterScope = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly scope: SyntaxNode;
  readonly name: string;
}): SyntaxNode | undefined =>
  request.syntaxApi.findAncestor(
    request.scope,
    (scope) =>
      request.syntaxApi.isFunctionLike(scope) &&
      scope.parameters.some(
        (parameter) =>
          findNamedBinding({
            syntaxApi: request.syntaxApi,
            binding: parameter.name,
            name: request.name,
          }) !== undefined,
      ),
  );

const findDroppedValueQuery = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly droppedValues: ReadonlySet<string>;
}): string | undefined => {
  const { syntaxApi, node, droppedValues } = request;
  const expression = syntaxApi.isTypeQueryNode(node) ? node.exprName : undefined;
  const name =
    expression !== undefined && syntaxApi.isQualifiedName(expression)
      ? expression.getFirstToken()
      : expression;
  if (
    name !== undefined &&
    syntaxApi.isIdentifier(name) &&
    droppedValues.has(name.text) &&
    findParameterScope({ syntaxApi, scope: node.parent, name: name.text }) === undefined
  ) {
    return name.text;
  }
  return syntaxApi.forEachChild(node, (child) =>
    findDroppedValueQuery({ ...request, node: child }),
  );
};

const refuseDroppedValueQuery = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly publication: StatementPublication;
  readonly droppedValues: ReadonlySet<string>;
}): StatementPublication => {
  if (request.publication.kind !== "kept" || request.droppedValues.size === 0)
    return request.publication;
  const name = findDroppedValueQuery({
    syntaxApi: request.syntaxApi,
    node: request.publication.statement,
    droppedValues: request.droppedValues,
  });
  return name === undefined
    ? request.publication
    : createRefusal({ kind: "dropped-value-queried", name });
};

const publishedLiteral = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): SyntaxNode =>
  request.syntaxApi.isStringLiteral(request.node) && SOURCE_SPECIFIER.test(request.node.text)
    ? request.syntaxApi.factory.createStringLiteral(
        publishedSpecifier({ specifier: request.node.text }),
      )
    : request.node;

const publishedImportType = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): SyntaxNode =>
  request.syntaxApi.isLiteralTypeNode(request.node) &&
  request.syntaxApi.isStringLiteral(request.node.literal)
    ? request.syntaxApi.factory.createLiteralTypeNode(
        request.syntaxApi.factory.createStringLiteral(
          publishedSpecifier({ specifier: request.node.literal.text }),
        ),
      )
    : request.node;

const moduleSyntaxOf = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly statement: Statement;
}): "module-syntax" | "other" =>
  request.syntaxApi.isImportDeclaration(request.statement) ||
  request.syntaxApi.isExportDeclaration(request.statement) ||
  request.syntaxApi.isExportAssignment(request.statement) ||
  visibilityOf(request) === "exported"
    ? "module-syntax"
    : "other";

const moduleMarkerFor = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly original: readonly Statement[];
  readonly kept: readonly Statement[];
}): readonly Statement[] => {
  const marks = (statements: readonly Statement[]): "module" | "script" =>
    statements.some(
      (statement) =>
        moduleSyntaxOf({ syntaxApi: request.syntaxApi, statement }) === "module-syntax",
    )
      ? "module"
      : "script";
  return marks(request.original) === "module" && marks(request.kept) === "script"
    ? [
        request.syntaxApi.factory.createExportDeclaration(
          undefined,
          false,
          request.syntaxApi.factory.createNamedExports([]),
        ),
      ]
    : [];
};

export type PublishedDeclarationText = {
  readonly text: string;
  readonly refusals: readonly DeclarationRefusal[];
};

export const createPublishedDeclarationText = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly path: string;
  readonly text: string;
  readonly role: DeclarationRole;
}): PublishedDeclarationText => {
  const syntaxApi = request.syntaxApi;
  const sourceFile = syntaxApi.createSourceFile(
    request.path,
    request.text,
    syntaxApi.ScriptTarget.Latest,
    true,
  );
  const bindings = bindingsIn({ syntaxApi, statements: sourceFile.statements });
  const decisions = sourceFile.statements.map((statement) => ({
    statement,
    publication: mapStatementToPublication({ syntaxApi, statement, bindings, role: request.role }),
  }));
  const droppedValues = new Set(
    decisions.flatMap(({ statement, publication }) =>
      publication.kind === "dropped" ? valueDeclarationNames({ syntaxApi, statement }) : [],
    ),
  );
  const publications = decisions.map(({ publication }) =>
    refuseDroppedValueQuery({ syntaxApi, publication, droppedValues }),
  );
  const kept = publications.flatMap((publication) =>
    publication.kind === "kept" ? [publication.statement] : [],
  );
  return {
    text: syntaxApi
      .createPrinter({ newLine: syntaxApi.NewLineKind.LineFeed })
      .printFile(
        syntaxApi.factory.updateSourceFile(sourceFile, [
          ...kept,
          ...moduleMarkerFor({ syntaxApi, original: sourceFile.statements, kept }),
        ]),
      ),
    refusals: publications.flatMap((publication) =>
      publication.kind === "refused" ? [publication.refusal] : [],
    ),
  };
};

const specifierTransformer =
  (request: { readonly syntaxApi: SyntaxApi }): DeclarationTransformerFactory =>
  (context) => {
    const syntaxApi = request.syntaxApi;
    const visit = (node: SyntaxNode): SyntaxNode => {
      if (syntaxApi.isImportDeclaration(node) || syntaxApi.isExportDeclaration(node)) {
        return syntaxApi.visitEachChild(
          node,
          (child) =>
            child === node.moduleSpecifier
              ? publishedLiteral({ syntaxApi, node: child })
              : visit(child),
          context,
        );
      }
      if (syntaxApi.isImportTypeNode(node)) {
        return syntaxApi.visitEachChild(
          node,
          (child) =>
            child === node.argument
              ? publishedImportType({ syntaxApi, node: child })
              : visit(child),
          context,
        );
      }
      return syntaxApi.visitEachChild(node, visit, context);
    };
    return (root) => syntaxApi.visitEachChild(root, visit, context);
  };

export const mapDiagnosticToDeclarationDiagnostic = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly root: string;
  readonly diagnostic: Diagnostic;
}): DeclarationDiagnostic => ({
  place:
    request.diagnostic.file === undefined
      ? { kind: "program" }
      : {
          kind: "file",
          path: repositoryPathOf({
            root: request.root,
            fileName: request.diagnostic.file.fileName,
          }),
        },
  message: {
    kind: "parser-text",
    parser: "typescript",
    text: request.syntaxApi.flattenDiagnosticMessageText(request.diagnostic.messageText, " "),
  },
});

const specifiersIn = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly text: string;
}): readonly string[] => {
  const scanned = request.syntaxApi.preProcessFile(request.text, true, true);
  return [...scanned.importedFiles, ...scanned.typeReferenceDirectives].map(
    (reference) => reference.fileName,
  );
};

const readProjectOptions = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly root: string;
}): Result<CompilerOptions, DeclarationFailure> => {
  const syntaxApi = request.syntaxApi;
  const read = syntaxApi.readConfigFile(`${request.root}${PROJECT_CONFIG}`, syntaxApi.sys.readFile);
  if (read.error !== undefined) {
    return {
      outcome: "failed",
      error: {
        kind: "project-config-unread",
        path: PROJECT_CONFIG,
        message: {
          kind: "parser-text",
          parser: "typescript",
          text: syntaxApi.flattenDiagnosticMessageText(read.error.messageText, " "),
        },
      },
    };
  }
  const parsed = syntaxApi.parseJsonConfigFileContent(read.config, syntaxApi.sys, request.root);
  return {
    outcome: "ok",
    value: { ...parsed.options, noEmit: false, declaration: true, emitDeclarationOnly: true },
  };
};

export const mapWrittenFilesToDeclarations = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly written: ReadonlyMap<string, string>;
  readonly entryDeclarations: ReadonlySet<string>;
}): readonly EmittedDeclaration[] =>
  [...request.written]
    .filter(([path]) => DECLARATION_FILE.test(path))
    .toSorted(([left], [right]) => compareCodeUnits({ left, right }))
    .map(([path, text]) => {
      const publication = createPublishedDeclarationText({
        syntaxApi: request.syntaxApi,
        path,
        text,
        role: request.entryDeclarations.has(path) ? "entry" : "internal",
      });
      return {
        path,
        text: publication.text,
        specifiers: specifiersIn({ syntaxApi: request.syntaxApi, text: publication.text }),
        refusals: publication.refusals,
      };
    });

const createDeclarationEmit = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly root: string;
  readonly options: CompilerOptions;
  readonly entryPoints: readonly string[];
}): DeclarationEmit => {
  const syntaxApi = request.syntaxApi;
  const written = new Map<string, string>();
  const host = syntaxApi.createCompilerHost(request.options);
  const program = syntaxApi.createProgram({
    rootNames: request.entryPoints.map((entryPoint) => `${request.root}${entryPoint}`),
    options: request.options,
    host: {
      ...host,
      writeFile: (fileName, text) => {
        written.set(repositoryPathOf({ root: request.root, fileName }), text);
      },
    },
  });
  const emitted = program.emit(undefined, undefined, undefined, true, {
    afterDeclarations: [specifierTransformer({ syntaxApi })],
  });
  return {
    declarations: mapWrittenFilesToDeclarations({
      syntaxApi,
      written,
      entryDeclarations: new Set(
        request.entryPoints.map((entryPoint) => mapSourceToDeclarationPath({ source: entryPoint })),
      ),
    }),
    diagnostics: [...syntaxApi.getPreEmitDiagnostics(program), ...emitted.diagnostics].map(
      (diagnostic) =>
        mapDiagnosticToDeclarationDiagnostic({ syntaxApi, root: request.root, diagnostic }),
    ),
  };
};

const runDeclarationEmit = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly sourceRoot: string;
  readonly entryPoints: readonly string[];
}): Emitted => {
  const root = repositoryRootOf(request);
  const options = readProjectOptions({ syntaxApi: request.syntaxApi, root });
  return options.outcome === "failed"
    ? options
    : {
        outcome: "ok",
        value: createDeclarationEmit({
          syntaxApi: request.syntaxApi,
          root,
          options: options.value,
          entryPoints: request.entryPoints,
        }),
      };
};

export const createTypeScriptDeclarationPort = (options: {
  readonly load: ParsePortLoader;
}): DeclarationPort => ({
  emit: async (request) => {
    const parsePort = await options.load({ installRoot: request.sourceRoot });
    return parsePort.outcome === "failed"
      ? { outcome: "failed", error: { kind: "typescript-unloaded", failures: parsePort.error } }
      : runDeclarationEmit({
          syntaxApi: parsePort.value.syntaxApi,
          sourceRoot: request.sourceRoot,
          entryPoints: request.entryPoints,
        });
  },
});

export const createDefaultTypeScriptDeclarationPort = (): DeclarationPort =>
  createTypeScriptDeclarationPort({
    load: (request) =>
      loadParsePort({
        peers: defaultTypeScriptPeers({ installRoot: request.installRoot, installForm: "source" }),
      }),
  });
