import type {
  CallExpression,
  Identifier,
  Statement,
  SyntaxApi,
  SyntaxNode,
  SyntaxTree,
  TypeScriptParsePort,
} from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-parse.ts";

export type UnboundReason = "unnamed" | "name-taken" | "outside-a-test-body" | "shares-a-line";

export type UnboundSite = { readonly line: number; readonly reason: UnboundReason };

export type BoundResults = { readonly text: string; readonly unbound: readonly UnboundSite[] };

type Binding = {
  readonly statement: Statement;
  readonly act: SyntaxNode;
  readonly name: string;
};

type Site =
  | { readonly bound: "yes"; readonly binding: Binding }
  | { readonly bound: "no"; readonly unbound: UnboundSite };

const TEST_CALLEES: ReadonlySet<string> = new Set(["it", "test"]);

const NAMED_ACTS: readonly { readonly pattern: RegExp; readonly part: number }[] = [
  { pattern: /^create([A-Z]\w*)$/u, part: 1 },
  { pattern: /^map\w*?To([A-Z]\w*)$/u, part: 1 },
  { pattern: /^(?:read|list|find|parse|load|render|collect)([A-Z]\w*)$/u, part: 1 },
  { pattern: /^([a-z]\w*)Of$/u, part: 1 },
  { pattern: /^[a-z]\w*?([A-Z][a-z]+(?:Text|Line|Lines))$/u, part: 1 },
  { pattern: /^[a-z]\w*(Text|Line|Lines)$/u, part: 1 },
];

const PARSES: ReadonlySet<string> = new Set(["parse", "safeParse"]);

const mapPascalCaseToCamelCase = (text: string): string =>
  `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

export const mapCalleeToBoundName = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly callee: string;
}): string | undefined => {
  const { syntaxApi, callee } = request;
  if (PARSES.has(callee)) return "parsed";
  const named = NAMED_ACTS.map(({ pattern, part }) => pattern.exec(callee)?.[part]).find(
    (part) => part !== undefined,
  );
  if (named === undefined) return undefined;
  const name = mapPascalCaseToCamelCase(named);
  return syntaxApi.identifierToKeywordKind(syntaxApi.factory.createIdentifier(name)) === undefined
    ? name
    : undefined;
};

type NodeRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

const mapCallToCalleeName = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly call: CallExpression;
}): string | undefined => {
  const { syntaxApi } = request;
  const callee = request.call.expression;
  if (syntaxApi.isIdentifier(callee)) return callee.text;
  return syntaxApi.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
};

const mapNodeToRootName = (request: NodeRequest): string | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isIdentifier(node)) return node.text;
  if (syntaxApi.isPropertyAccessExpression(node) || syntaxApi.isCallExpression(node)) {
    return mapNodeToRootName({ syntaxApi, node: node.expression });
  }
  return undefined;
};

const EXPECT_CALLEES: ReadonlySet<string> = new Set(["expect", "expect.soft"]);

const mapNodeToCalleePath = (request: NodeRequest): string | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isIdentifier(node)) return node.text;
  if (!syntaxApi.isPropertyAccessExpression(node)) return undefined;
  const owner = mapNodeToCalleePath({ syntaxApi, node: node.expression });
  return owner === undefined ? undefined : `${owner}.${node.name.text}`;
};

const findExpectCall = (request: NodeRequest): CallExpression | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isCallExpression(node)) {
    return EXPECT_CALLEES.has(mapNodeToCalleePath({ syntaxApi, node: node.expression }) ?? "")
      ? node
      : findExpectCall({ syntaxApi, node: node.expression });
  }
  if (syntaxApi.isPropertyAccessExpression(node) || syntaxApi.isAwaitExpression(node)) {
    return findExpectCall({ syntaxApi, node: node.expression });
  }
  return undefined;
};

const findActCall = (request: NodeRequest): CallExpression | undefined => {
  const { syntaxApi, node } = request;
  const called = syntaxApi.isAwaitExpression(node) ? node.expression : node;
  return syntaxApi.isCallExpression(called) ? called : undefined;
};

const findAct = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly expectCall: CallExpression;
}): SyntaxNode | undefined => {
  const [act] = request.expectCall.arguments;
  return act !== undefined && findActCall({ syntaxApi: request.syntaxApi, node: act }) !== undefined
    ? act
    : undefined;
};

const findTestCall = (request: NodeRequest): CallExpression | undefined => {
  const { syntaxApi } = request;
  const block = request.node.parent;
  if (!syntaxApi.isBlock(block)) return undefined;
  const testFunction = block.parent;
  if (!syntaxApi.isArrowFunction(testFunction) && !syntaxApi.isFunctionExpression(testFunction)) {
    return undefined;
  }
  const test = testFunction.parent;
  return syntaxApi.isCallExpression(test) &&
    TEST_CALLEES.has(mapNodeToRootName({ syntaxApi, node: test.expression }) ?? "")
    ? test
    : undefined;
};

const listBindingNames = (request: NodeRequest): readonly string[] => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isIdentifier(node)) return [node.text];
  if (!syntaxApi.isObjectBindingPattern(node) && !syntaxApi.isArrayBindingPattern(node)) return [];
  return node.elements.flatMap((element) =>
    syntaxApi.isOmittedExpression(element)
      ? []
      : listBindingNames({ syntaxApi, node: element.name }),
  );
};

const listImportedNames = (request: NodeRequest): readonly string[] => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isImportDeclaration(node)) return [];
  const clause = node.importClause;
  const bindings = clause?.namedBindings;
  return [
    ...(clause?.name === undefined ? [] : [clause.name.text]),
    ...(bindings === undefined
      ? []
      : syntaxApi.isNamespaceImport(bindings)
        ? [bindings.name.text]
        : bindings.elements.map((element) => element.name.text)),
  ];
};

const listDeclaredNames = (request: NodeRequest): readonly string[] => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isVariableStatement(node)) {
    return node.declarationList.declarations.flatMap(({ name }) =>
      listBindingNames({ syntaxApi, node: name }),
    );
  }
  if (
    (syntaxApi.isFunctionDeclaration(node) || syntaxApi.isClassDeclaration(node)) &&
    node.name !== undefined
  ) {
    return [node.name.text];
  }
  return listImportedNames(request);
};

type IdentifierUse = "reference" | "member-name";

const mapIdentifierToUse = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly identifier: Identifier;
}): IdentifierUse => {
  const { syntaxApi, identifier } = request;
  const parent = identifier.parent;
  return (syntaxApi.isPropertyAccessExpression(parent) && parent.name === identifier) ||
    (syntaxApi.isPropertyAssignment(parent) && parent.name === identifier) ||
    (syntaxApi.isBindingElement(parent) && parent.propertyName === identifier) ||
    (syntaxApi.isPropertySignature(parent) && parent.name === identifier)
    ? "member-name"
    : "reference";
};

const listNamesWithin = (request: NodeRequest): readonly string[] => {
  const { syntaxApi } = request;
  const names: string[] = [];
  const visit = (child: SyntaxNode): void => {
    if (
      syntaxApi.isIdentifier(child) &&
      mapIdentifierToUse({ syntaxApi, identifier: child }) === "reference"
    ) {
      names.push(child.text);
    }
    syntaxApi.forEachChild(child, visit);
  };
  visit(request.node);
  return names;
};

const listScopeNames = (request: NodeRequest): readonly string[] => {
  const { syntaxApi } = request;
  const parent = request.node.parent;
  if (parent === undefined) return [];
  const here =
    syntaxApi.isBlock(parent) || syntaxApi.isSourceFile(parent)
      ? parent.statements.flatMap((node) => listDeclaredNames({ syntaxApi, node }))
      : syntaxApi.isFunctionLike(parent)
        ? parent.parameters.flatMap(({ name }) => listBindingNames({ syntaxApi, node: name }))
        : [];
  return [...here, ...listScopeNames({ syntaxApi, node: parent })];
};

const createTakenNames = (request: NodeRequest): ReadonlySet<string> =>
  new Set([
    ...listScopeNames(request),
    ...listNamesWithin({ syntaxApi: request.syntaxApi, node: request.node.parent }),
  ]);

const mapStartToLineStart = (request: { readonly text: string; readonly start: number }): number =>
  request.text.lastIndexOf("\n", request.start - 1) + 1;

const createSite = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
  readonly statement: Statement;
  readonly act: SyntaxNode;
  readonly chosen: ReadonlyMap<SyntaxNode, readonly string[]>;
}): Site => {
  const { syntaxApi, tree, statement, act } = request;
  const line = tree.getLineAndCharacterOfPosition(statement.getStart(tree)).line + 1;
  if (findTestCall({ syntaxApi, node: statement }) === undefined) {
    return { bound: "no", unbound: { line, reason: "outside-a-test-body" } };
  }
  const start = statement.getStart(tree);
  if (tree.text.slice(mapStartToLineStart({ text: tree.text, start }), start).trim() !== "") {
    return { bound: "no", unbound: { line, reason: "shares-a-line" } };
  }
  const call = findActCall({ syntaxApi, node: act });
  const callee = call === undefined ? undefined : mapCallToCalleeName({ syntaxApi, call });
  const name = callee === undefined ? undefined : mapCalleeToBoundName({ syntaxApi, callee });
  if (name === undefined) return { bound: "no", unbound: { line, reason: "unnamed" } };
  return (request.chosen.get(statement.parent) ?? []).includes(name) ||
    createTakenNames({ syntaxApi, node: statement }).has(name)
    ? { bound: "no", unbound: { line, reason: "name-taken" } }
    : { bound: "yes", binding: { statement, act, name } };
};

const findStatementAct = (request: NodeRequest): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  const expectCall = syntaxApi.isExpressionStatement(node)
    ? findExpectCall({ syntaxApi, node: node.expression })
    : undefined;
  return expectCall === undefined ? undefined : findAct({ syntaxApi, expectCall });
};

const listSites = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
}): readonly Site[] => {
  const { syntaxApi, tree } = request;
  const sites: Site[] = [];
  const chosen = new Map<SyntaxNode, readonly string[]>();
  const visit = (node: SyntaxNode): void => {
    const act = findStatementAct({ syntaxApi, node });
    if (syntaxApi.isExpressionStatement(node) && act !== undefined) {
      const site = createSite({ syntaxApi, tree, statement: node, act, chosen });
      if (site.bound === "yes") {
        chosen.set(node.parent, [...(chosen.get(node.parent) ?? []), site.binding.name]);
      }
      sites.push(site);
    }
    syntaxApi.forEachChild(node, visit);
  };
  visit(tree);
  return sites;
};

const createGapBefore = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly text: string;
  readonly statement: Statement;
  readonly lineStart: number;
}): string => {
  const block = request.statement.parent;
  const statements: readonly Statement[] = request.syntaxApi.isBlock(block) ? block.statements : [];
  const previous = statements[statements.indexOf(request.statement) - 1];
  return previous === undefined ||
    /\n[ \t]*\n/u.test(request.text.slice(previous.getEnd(), request.lineStart))
    ? ""
    : "\n";
};

const mapBindingToText = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly tree: SyntaxTree;
  readonly text: string;
  readonly binding: Binding;
}): string => {
  const { syntaxApi, tree, text, binding } = request;
  const start = binding.statement.getStart(tree);
  const lineStart = mapStartToLineStart({ text, start });
  const indent = text.slice(lineStart, start);
  const gap = createGapBefore({ syntaxApi, text, statement: binding.statement, lineStart });
  const declaration = `${gap}${indent}const ${binding.name} = ${binding.act.getText(tree)};\n\n`;
  const assertion = `${indent}${text.slice(start, binding.act.getStart(tree))}${binding.name}${text.slice(binding.act.getEnd(), binding.statement.getEnd())}`;
  return `${text.slice(0, lineStart)}${declaration}${assertion}${text.slice(binding.statement.getEnd())}`;
};

export const createBoundResults = (request: {
  readonly parsePort: TypeScriptParsePort;
  readonly fileName: string;
  readonly text: string;
}): BoundResults => {
  const { syntaxApi } = request.parsePort;
  const tree = request.parsePort.parse({ fileName: request.fileName, source: request.text });
  const sites = listSites({ syntaxApi, tree });
  const bindings = sites
    .flatMap((site) => (site.bound === "yes" ? [site.binding] : []))
    .toSorted((left, right) => right.statement.getStart(tree) - left.statement.getStart(tree));
  return {
    text: bindings.reduce(
      (text, binding) => mapBindingToText({ syntaxApi, tree, text, binding }),
      request.text,
    ),
    unbound: sites.flatMap((site) => (site.bound === "no" ? [site.unbound] : [])),
  };
};
