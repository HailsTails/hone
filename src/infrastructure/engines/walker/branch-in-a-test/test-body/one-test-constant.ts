import type { Identifier, SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import { mapIdentifierToRole } from "./identifier-role.ts";
import type { TestBodyForm } from "./test-body-logic.ts";
import { mapFunctionToTestBody } from "./test-callback.ts";

type ConstantRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

type Reader =
  | { readonly kind: "a-test"; readonly testBody: SyntaxNode }
  | { readonly kind: "elsewhere" };

export type ReadConstantReaders = (name: Identifier) => readonly Reader[];

export const ONE_TEST_CONSTANT: TestBodyForm = {
  introducedIn: "1",
  describes: "logic",
  remedy: {
    fix: "Only one test reads this module constant, so that test's input sits away from it. Write the value in the test that reads it, and keep module constants for values several tests share.",
    form: "a-module-constant-one-test-reads",
  },
};

const findModuleConstantName = (request: ConstantRequest): Identifier | undefined => {
  const { syntaxApi, node } = request;
  if (
    !syntaxApi.isVariableDeclaration(node) ||
    !syntaxApi.isIdentifier(node.name) ||
    node.initializer === undefined
  )
    return undefined;
  const statement = node.parent.parent;
  const moduleConstant =
    (node.parent.flags & syntaxApi.NodeFlags.Const) === syntaxApi.NodeFlags.Const &&
    syntaxApi.isVariableStatement(statement) &&
    syntaxApi.isSourceFile(statement.parent);
  if (!moduleConstant) return undefined;
  const exported = syntaxApi
    .getModifiers(statement)
    ?.some((modifier) => modifier.kind === syntaxApi.SyntaxKind.ExportKeyword);
  return exported === true ? undefined : node.name;
};

const findTestBodyAround = (request: ConstantRequest): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isSourceFile(node)) return undefined;
  const testBody = syntaxApi.isFunctionLike(node) ? mapFunctionToTestBody(request) : undefined;
  return testBody ?? findTestBodyAround({ syntaxApi, node: node.parent });
};

const mapNodeToIdentifiers = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): readonly Identifier[] => {
  const { syntaxApi, node } = request;
  return syntaxApi.isIdentifier(node)
    ? [node]
    : node.getChildren().flatMap((child) => mapNodeToIdentifiers({ syntaxApi, node: child }));
};

export const createConstantReadLookup = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly sourceFile: SyntaxNode;
}): ReadConstantReaders => {
  const { syntaxApi, sourceFile } = request;
  let identifiersByText: ReadonlyMap<string, readonly Identifier[]> | undefined;
  return (name) => {
    identifiersByText ??= Map.groupBy(
      mapNodeToIdentifiers({ syntaxApi, node: sourceFile }),
      (identifier) => identifier.text,
    );
    return (identifiersByText.get(name.text) ?? []).flatMap((node) => {
      const read = node !== name && mapIdentifierToRole({ syntaxApi, node }) === "a-read";
      if (!read) return [];
      const testBody = findTestBodyAround({ syntaxApi, node: node.parent });
      return [testBody === undefined ? { kind: "elsewhere" } : { kind: "a-test", testBody }];
    });
  };
};

export const findOneTestConstantForm = (
  request: ConstantRequest & { readonly readReaders: ReadConstantReaders },
): TestBodyForm | undefined => {
  const name = findModuleConstantName(request);
  if (name === undefined) return undefined;
  const readers = request.readReaders(name);
  const testBodies = new Set(
    readers.map((reader) => (reader.kind === "a-test" ? reader.testBody : undefined)),
  );
  return testBodies.size === 1 && !testBodies.has(undefined) ? ONE_TEST_CONSTANT : undefined;
};
