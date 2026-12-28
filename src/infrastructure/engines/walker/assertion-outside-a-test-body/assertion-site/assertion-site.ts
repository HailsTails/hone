import { sourceBindingsPerFile } from "../../runner/pieces/source-bindings.ts";
import {
  mapFileToTestEligibility,
  typeScriptSourceEligibility,
} from "../../runner/pieces/source-scope.ts";
import { calleeRootOf } from "../../runner/pieces/syntax-callee-root.ts";
import { type SyntaxVisit, createSyntaxNodeCheck } from "../../runner/pieces/syntax-node-check.ts";
import {
  outermostParenthesesOf,
  withoutParentheses,
} from "../../runner/pieces/syntax-parentheses.ts";
import { vitestImportedNameOf } from "../../runner/pieces/vitest-import.ts";
import type { PerFileWalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type {
  Identifier,
  ImportSpecifier,
  SyntaxTree,
  TypeChecker,
} from "../../runner/toolchain/typescript-parse.ts";

type NodeVisit = Pick<SyntaxVisit, "syntaxApi" | "node">;
type TestContext = NodeVisit & { readonly bindingsOf: () => TypeChecker };
type TestBinding = TestContext & { readonly visited: ReadonlySet<NodeVisit["node"]> };
type TestKind = "test" | "other";
type TestPlacement = "inside" | "outside";
type AssertionKind = "assertion" | "other";
type AssertionSite = { readonly at: Identifier; readonly snippet: string };
type VitestAssertion = { readonly name: string; readonly declaration: ImportSpecifier };
type VitestAssertions = ReadonlyMap<string, VitestAssertion>;
type AssertionTarget = { readonly root: Identifier; readonly method: string | undefined };
type TestFileEligibility = "eligible" | "skipped";

const EXPECT_METHODS = new Set(["soft", "poll", "assertions", "hasAssertions", "unreachable"]);

const mapCallToAssertionTarget = ({ syntaxApi, node }: NodeVisit): AssertionTarget | undefined => {
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const callee = node.expression;
  if (syntaxApi.isIdentifier(callee)) return { root: callee, method: undefined };
  if (syntaxApi.isPropertyAccessExpression(callee) && syntaxApi.isIdentifier(callee.expression)) {
    return { root: callee.expression, method: callee.name.text };
  }
  return undefined;
};

const mapNameToTestKind = (name: string | undefined): TestKind =>
  name === "it" || name === "test" ? "test" : "other";

const firstMemberNameOf = (
  request: NodeVisit & { readonly root: Identifier },
): string | undefined => {
  const { syntaxApi, root } = request;
  const receiver = outermostParenthesesOf({ syntaxApi, node: root });
  const member = receiver.parent;
  if (syntaxApi.isPropertyAccessExpression(member) && member.expression === receiver)
    return member.name.text;
  if (
    syntaxApi.isElementAccessExpression(member) &&
    member.expression === receiver &&
    syntaxApi.isStringLiteralLike(member.argumentExpression)
  )
    return member.argumentExpression.text;
  return undefined;
};

const mapBindingToExtendedTestKind = (request: TestBinding): TestKind => {
  const { syntaxApi, node, visited } = request;
  if (visited.has(node)) return "other";
  if (!syntaxApi.isVariableDeclaration(node) || node.initializer === undefined) return "other";
  if (!syntaxApi.isVariableDeclarationList(node.parent)) return "other";
  if ((node.parent.flags & syntaxApi.NodeFlags.Const) === 0) return "other";
  const initializerCall = withoutParentheses({ syntaxApi, node: node.initializer });
  if (
    !syntaxApi.isCallExpression(initializerCall) ||
    !syntaxApi.isPropertyAccessExpression(initializerCall.expression)
  )
    return "other";
  if (initializerCall.expression.name.text !== "extend") return "other";
  const root = calleeRootOf({ syntaxApi, node: initializerCall.expression.expression });
  return root === undefined
    ? "other"
    : mapBindingToTestKind({ ...request, root, visited: new Set([...visited, node]) });
};

const mapBindingToTestKind = (request: TestBinding & { readonly root: Identifier }): TestKind => {
  const { bindingsOf, root, syntaxApi } = request;
  const declarations = bindingsOf().getSymbolAtLocation(root)?.declarations ?? [];
  if (declarations.length === 0) return mapNameToTestKind(root.text);
  return declarations.some((node) => {
    const imported = vitestImportedNameOf({ syntaxApi, node });
    return (
      mapNameToTestKind(imported) === "test" ||
      (imported === "*" && mapNameToTestKind(firstMemberNameOf(request)) === "test") ||
      mapBindingToExtendedTestKind({ ...request, node }) === "test"
    );
  })
    ? "test"
    : "other";
};

const mapArgumentToTestKind = (request: TestContext): TestKind => {
  const { syntaxApi, node } = request;
  const callback = outermostParenthesesOf({ syntaxApi, node });
  const parent = callback.parent;
  if (
    !syntaxApi.isCallExpression(parent) ||
    !parent.arguments.slice(1).some((argument) => argument === callback)
  )
    return "other";
  const root = calleeRootOf({ syntaxApi, node: parent.expression });
  return root === undefined
    ? "other"
    : mapBindingToTestKind({ ...request, root, visited: new Set() });
};

const mapNodeToTestPlacement = (request: TestContext): TestPlacement => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isSourceFile(node)) return "outside";
  if (syntaxApi.isFunctionLike(node) && mapArgumentToTestKind(request) === "test") return "inside";
  return mapNodeToTestPlacement({ ...request, node: node.parent });
};

const mapSourceToVitestAssertions = ({
  syntaxApi,
  sourceFile,
}: Pick<SyntaxVisit, "syntaxApi" | "sourceFile">): VitestAssertions =>
  new Map(
    sourceFile.statements.flatMap((statement) => {
      if (!syntaxApi.isImportDeclaration(statement)) return [];
      const bindings = statement.importClause?.namedBindings;
      if (bindings === undefined || !syntaxApi.isNamedImports(bindings)) return [];
      return bindings.elements.flatMap<readonly [string, VitestAssertion]>((declaration) => {
        const name = vitestImportedNameOf({ syntaxApi, node: declaration });
        return name === "expect" || name === "assert"
          ? [[declaration.name.text, { name, declaration }]]
          : [];
      });
    }),
  );

const mapCallToAssertionKind = (request: {
  readonly name: string | undefined;
  readonly method: string | undefined;
}): AssertionKind => {
  if (request.name === "assert") return "assertion";
  if (request.name !== "expect") return "other";
  return request.method === undefined || EXPECT_METHODS.has(request.method) ? "assertion" : "other";
};

const createSite = (root: Identifier): AssertionSite => ({ at: root, snippet: root.text });

const mapRootToDeclarationCount = (request: TestContext & { readonly root: Identifier }): number =>
  request.bindingsOf().getSymbolAtLocation(request.root)?.declarations?.length ?? 0;

const mapTargetToGlobalSite = (
  request: TestContext & AssertionTarget & { readonly eligibility: TestFileEligibility },
): AssertionSite | undefined | "not-global" => {
  const { root, method, eligibility } = request;
  if (eligibility !== "eligible") return "not-global";
  if (mapCallToAssertionKind({ name: root.text, method }) === "other") return "not-global";
  if (mapRootToDeclarationCount(request) !== 0) return "not-global";
  return mapNodeToTestPlacement(request) === "inside" ? undefined : createSite(root);
};

const mapTargetToImportedSite = (
  request: TestContext & AssertionTarget & { readonly imports: VitestAssertions },
): AssertionSite | undefined => {
  const { root, method, imports, bindingsOf } = request;
  const imported = imports.get(root.text);
  if (imported === undefined) return undefined;
  if (mapCallToAssertionKind({ name: imported.name, method }) === "other") return undefined;
  if (mapNodeToTestPlacement(request) === "inside") return undefined;
  const declarations = bindingsOf().getSymbolAtLocation(root)?.declarations ?? [];
  return declarations.includes(imported.declaration) ? createSite(root) : undefined;
};

export const check: PerFileWalkerPiece = {
  createPerFileCheck: (request) => {
    const sourceImports = new WeakMap<SyntaxTree, VitestAssertions>();
    const fileBindingsOf = sourceBindingsPerFile();
    const mapVisitToVitestAssertions = ({
      syntaxApi,
      sourceFile,
    }: Pick<SyntaxVisit, "syntaxApi" | "sourceFile">): VitestAssertions => {
      const imports =
        sourceImports.get(sourceFile) ?? mapSourceToVitestAssertions({ syntaxApi, sourceFile });
      sourceImports.set(sourceFile, imports);
      return imports;
    };
    return createSyntaxNodeCheck({
      eligibility: typeScriptSourceEligibility,
      found: (visit) => {
        const target = mapCallToAssertionTarget(visit);
        if (target === undefined) return undefined;
        const { file, syntaxApi, sourceFile } = visit;
        const context = {
          ...visit,
          ...target,
          bindingsOf: (): TypeChecker => fileBindingsOf({ syntaxApi, sourceFile }),
        };
        const eligibility = mapFileToTestEligibility({
          file,
          testFiles: request.testFiles,
        });
        const globalSite = mapTargetToGlobalSite({ ...context, eligibility });
        if (globalSite !== "not-global") return globalSite;
        return mapTargetToImportedSite({ ...context, imports: mapVisitToVitestAssertions(visit) });
      },
    }).createPerFileCheck(request);
  },
};
