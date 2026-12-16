import type { SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import type { TestBodyForm } from "./test-body-logic.ts";
import { mapExpressionToRoot, mapFunctionToTestBody } from "./test-callback.ts";

type BuildRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

type Argument = "written-out" | "other";

type Build = "a-build" | "other";

const UNBUILDING_ROOTS: ReadonlySet<string> = new Set(["expect", "assert", "vi"]);

const CONSTANT_NAME = /^[A-Z][A-Z0-9_]*$/;

const DOUBLE_SETUP_PREFIX = "mock";

export const VALUE_BUILT_TWICE: TestBodyForm = {
  introducedIn: "1",
  describes: "logic",
  remedy: {
    fix: "The test builds a value it already built, so a reader cannot tell whether the two are meant to be one value. Build it once, bind it to a name and pass that name.",
    form: "a-call-repeated-with-the-same-arguments",
  },
};

const mapArgumentToKind = (request: BuildRequest): Argument => {
  const { syntaxApi, node } = request;
  const writtenOut =
    syntaxApi.isStringLiteral(node) ||
    syntaxApi.isNoSubstitutionTemplateLiteral(node) ||
    syntaxApi.isNumericLiteral(node) ||
    node.kind === syntaxApi.SyntaxKind.TrueKeyword ||
    node.kind === syntaxApi.SyntaxKind.FalseKeyword ||
    (syntaxApi.isIdentifier(node) && CONSTANT_NAME.test(node.text));
  if (writtenOut) return "written-out";
  if (syntaxApi.isArrayLiteralExpression(node))
    return node.elements.every(
      (element) => mapArgumentToKind({ syntaxApi, node: element }) === "written-out",
    )
      ? "written-out"
      : "other";
  if (!syntaxApi.isObjectLiteralExpression(node)) return "other";
  return node.properties.every(
    (property) =>
      syntaxApi.isPropertyAssignment(property) &&
      mapArgumentToKind({ syntaxApi, node: property.initializer }) === "written-out",
  )
    ? "written-out"
    : "other";
};

const mapCallToUse = (request: BuildRequest): "discarded" | "kept" => {
  const { syntaxApi, node } = request;
  const holder = syntaxApi.isAwaitExpression(node.parent) ? node.parent.parent : node.parent;
  return syntaxApi.isExpressionStatement(holder) ? "discarded" : "kept";
};

const mapCallToBuild = (request: BuildRequest): Build => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node) || node.arguments.length === 0) return "other";
  const callee = node.expression;
  const setsUpADouble =
    syntaxApi.isPropertyAccessExpression(callee) &&
    callee.name.text.startsWith(DOUBLE_SETUP_PREFIX);
  const root = mapExpressionToRoot({ syntaxApi, node: callee });
  const unbuilding = syntaxApi.isIdentifier(root) && UNBUILDING_ROOTS.has(root.text);
  if (setsUpADouble || unbuilding || mapCallToUse(request) === "discarded") return "other";
  return node.arguments.every(
    (argument) => mapArgumentToKind({ syntaxApi, node: argument }) === "written-out",
  )
    ? "a-build"
    : "other";
};

const findTestBody = (request: BuildRequest): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isSourceFile(node)) return undefined;
  if (syntaxApi.isFunctionLike(node)) return mapFunctionToTestBody(request);
  return findTestBody({ syntaxApi, node: node.parent });
};

const findEarlierBuild = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
  readonly build: SyntaxNode;
}): SyntaxNode | undefined => {
  const { syntaxApi, node, build } = request;
  if (node.getStart() >= build.getStart() || syntaxApi.isFunctionLike(node)) return undefined;
  const sameBuild =
    mapCallToBuild({ syntaxApi, node }) === "a-build" && node.getText() === build.getText();
  if (sameBuild) return node;
  return syntaxApi.forEachChild(node, (child) =>
    findEarlierBuild({ syntaxApi, node: child, build }),
  );
};

export const findValueBuiltTwiceForm = (request: BuildRequest): TestBodyForm | undefined => {
  const { syntaxApi, node } = request;
  if (mapCallToBuild(request) === "other") return undefined;
  const testBody = findTestBody({ syntaxApi, node: node.parent });
  if (testBody === undefined) return undefined;
  const earlier = syntaxApi.forEachChild(testBody, (child) =>
    findEarlierBuild({ syntaxApi, node: child, build: node }),
  );
  return earlier === undefined ? undefined : VALUE_BUILT_TWICE;
};
