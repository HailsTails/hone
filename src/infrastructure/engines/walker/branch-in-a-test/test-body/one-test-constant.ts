import type { Identifier, SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import { mapIdentifierToRole } from "./identifier-role.ts";
import type { TestBodyForm } from "./test-body-logic.ts";
import { mapFunctionToTestBody } from "./test-callback.ts";

type ConstantRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

type Reader =
  | { readonly kind: "a-test"; readonly testBody: SyntaxNode }
  | { readonly kind: "elsewhere" };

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

const mapNodeToReaders = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly name: Identifier;
}): readonly Reader[] => {
  const { syntaxApi, node, name } = request;
  if (!syntaxApi.isIdentifier(node))
    return node
      .getChildren()
      .flatMap((child) => mapNodeToReaders({ syntaxApi, node: child, name }));
  const read =
    node !== name &&
    node.text === name.text &&
    mapIdentifierToRole({ syntaxApi, node }) === "a-read";
  if (!read) return [];
  const testBody = findTestBodyAround({ syntaxApi, node: node.parent });
  return [testBody === undefined ? { kind: "elsewhere" } : { kind: "a-test", testBody }];
};

export const findOneTestConstantForm = (request: ConstantRequest): TestBodyForm | undefined => {
  const name = findModuleConstantName(request);
  if (name === undefined) return undefined;
  const readers = mapNodeToReaders({
    syntaxApi: request.syntaxApi,
    node: name.getSourceFile(),
    name,
  });
  const testBodies = new Set(
    readers.map((reader) => (reader.kind === "a-test" ? reader.testBody : undefined)),
  );
  return testBodies.size === 1 && !testBodies.has(undefined) ? ONE_TEST_CONSTANT : undefined;
};
