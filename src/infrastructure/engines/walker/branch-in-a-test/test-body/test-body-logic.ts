import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import { createModuleOriginReader, type ReadModuleOrigin } from "../../runner/own-modules.ts";
import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import { sourceSnippetAt } from "../../runner/pieces/source-snippet.ts";
import { findSatisfiesOperand } from "../../runner/pieces/syntax-satisfies.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";
import type {
  CallExpression,
  Identifier,
  PropertyAccessExpression,
  SyntaxApi,
  SyntaxNode,
} from "../../runner/toolchain/typescript-parse.ts";
import {
  createConstantReadLookup,
  findOneTestConstantForm,
  ONE_TEST_CONSTANT,
} from "./one-test-constant.ts";
import { findPartialMatchForm, PARTIAL_OBJECT_MATCH } from "./partial-match.ts";
import type piece from "./piece.json";
import { findTestStepForm, TEST_STEP_FORMS } from "./test-steps.ts";
import { findValueBuiltTwiceForm, VALUE_BUILT_TWICE } from "./value-built-twice.ts";

type TestBodyFormName = keyof typeof piece.forms;

type Remedy = NonNullable<PieceHit["remedy"]> & { readonly form: TestBodyFormName };

export type TestBodyForm = {
  readonly introducedIn: WrittenEdition;
  readonly describes: "logic" | "an-assertion-shape";
  readonly remedy: Remedy;
};

type FormRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

type DeclarationsOf = (node: SyntaxNode) => readonly SyntaxNode[];

type BodyRequest = FormRequest & {
  readonly declarationsOf: DeclarationsOf;
  readonly readModuleOrigin: ReadModuleOrigin;
};

const SECOND_EDITION: WrittenEdition = "2";

const createFirstEditionForm = (
  remedy: Remedy,
  describes: TestBodyForm["describes"] = "logic",
): TestBodyForm => ({
  introducedIn: "1",
  describes,
  remedy,
});

const createSecondEditionForm = (remedy: Remedy): TestBodyForm => ({
  introducedIn: SECOND_EDITION,
  describes: "logic",
  remedy,
});

const createThirdEditionForm = (remedy: Remedy): TestBodyForm => ({
  introducedIn: "3",
  describes: "logic",
  remedy,
});

const BRANCHING = createFirstEditionForm({
  fix: "The test branches because the unit can return more than one shape. Give each outcome its own test or make the return type express the one outcome callers can rely on.",
  form: "branching-with-if",
});
const TRY_BLOCK = createFirstEditionForm({
  fix: "Catching inside the test can let it pass when no error occurs. Assert the failure the unit returns. Where an adapter's caller relies on a throw, assert the throw.",
  form: "a-try-block",
});
const TERNARY = createFirstEditionForm({
  fix: "The test chooses between values at runtime. State the expected value for each case so the assertion cannot adapt to the result.",
  form: "a-ternary",
});
const LET = createFirstEditionForm({
  fix: "A reassigned local makes the test depend on hidden state. Keep the expected values fixed and assert the interaction you need to observe.",
  form: "a-let",
});
const PICKING_METHOD = createFirstEditionForm({
  fix: "Selecting an element can discard data the caller should see. Assert the whole returned collection.",
  form: "a-method-that-picks-or-tests-an-element",
});
const COMPUTING_METHOD = createFirstEditionForm({
  fix: "Computing the expectation can repeat the mistake in the implementation. Write the expected value out.",
  form: "a-method-that-computes-a-value",
});
const MUTATING_METHOD = createFirstEditionForm({
  fix: "Mutating the expected collection obscures its final state. State the finished collection so the reader can see what should be returned.",
  form: "a-method-that-mutates",
});
const SHORT_CIRCUIT = createSecondEditionForm({
  fix: "Short-circuiting lets the test skip a case when the unit returns an optional or falsy value. Make required output explicit in the unit's type or test each outcome separately.",
  form: "a-short-circuit",
});
const INDEXED_OPTIONAL_CHAIN = createSecondEditionForm({
  fix: "Optional access hides whether the expected element exists. Assert the whole collection, or assert that the element is defined and then read it.",
  form: "an-optional-chain-after-an-index",
});
const MOCK_CALL_OPTIONAL_CHAIN = createSecondEditionForm({
  fix: "Optional access hides whether the dependency was called. Assert the expected call and its arguments.",
  form: "an-optional-chain-on-a-mock-call",
});
const MOCK_RESULT_OPTIONAL_CHAIN = createSecondEditionForm({
  fix: "Optional access hides whether the dependency returned a value. Write out what the collaborator gives back, then check what the unit returns and the call it makes.",
  form: "an-optional-chain-on-a-mock-result",
});
const PROPERTY_OPTIONAL_CHAIN = createSecondEditionForm({
  fix: "The returned object can omit a property the caller needs. Make that property required in the unit's return type or test its absence as a separate outcome.",
  form: "an-optional-chain-on-a-property",
});
const OPTIONAL_CALL = createSecondEditionForm({
  fix: "The unit's output makes the function optional, so callers cannot count on being able to call it. Make the function required in the return type or test the absent case separately.",
  form: "an-optional-call",
});
const SWITCH = createSecondEditionForm({
  fix: "The test branches on a value and can omit assertions for unexpected cases. State the expected outcome for each case separately.",
  form: "a-switch",
});
const JSON_CALL = createSecondEditionForm({
  fix: "Serializing or parsing inside the test can obscure the returned structure. Assert the object the caller needs and leave its wire format to the boundary adapter.",
  form: "serialising-or-parsing-json",
});
const OBJECT_ASSIGN = createSecondEditionForm({
  fix: "Building the expected object by mutation obscures its final shape. Write the whole expected object out, every field the unit returns included.",
  form: "merging-objects",
});
const OBJECT_FROM_ENTRIES = createSecondEditionForm({
  fix: "Building the expected object from entries hides the shape the assertion promises. Write the whole object out.",
  form: "building-an-object-from-entries",
});
const ARRAY_FROM = createSecondEditionForm({
  fix: "Generating the expected array hides the sequence being asserted. Write the array out.",
  form: "building-an-array-from-a-length",
});
const MATH_CALL = createSecondEditionForm({
  fix: "Calculating the expected number can reproduce the implementation's error. State the expected number directly.",
  form: "a-math-call",
});
const TEMPLATE_IN_EXPECTED_VALUE = createThirdEditionForm({
  fix: "Building the expected text from a template can repeat the mistake in the implementation. Write the expected text out.",
  form: "building-an-expected-value-from-a-template",
});
const TEMPLATE_IN_A_PROPERTY_VALUE: TestBodyForm = {
  ...TEMPLATE_IN_EXPECTED_VALUE,
  introducedIn: "4",
};
const CALL_PASSED_TO_EXPECT = createFirstEditionForm(
  {
    fix: "Acting inside the assertion hides what the test acted on. Bind the result to a name, then assert that name.",
    form: "a-call-passed-to-expect",
  },
  "an-assertion-shape",
);
const CALL_INSIDE_THE_VALUE_PASSED_TO_EXPECT: TestBodyForm = {
  ...CALL_PASSED_TO_EXPECT,
  introducedIn: "4",
};
const PASSED_ON_FUNCTION: Remedy = {
  fix: "A callback with its own logic makes the test depend on a second implementation. Give the collaborator a fixed answer and assert how it was used.",
  form: "logic-inside-a-function-the-test-passes-on",
};

const FORMS_IN_PAGE_ORDER: readonly TestBodyForm[] = [
  BRANCHING,
  TRY_BLOCK,
  TERNARY,
  LET,
  PICKING_METHOD,
  COMPUTING_METHOD,
  MUTATING_METHOD,
  SHORT_CIRCUIT,
  INDEXED_OPTIONAL_CHAIN,
  MOCK_CALL_OPTIONAL_CHAIN,
  MOCK_RESULT_OPTIONAL_CHAIN,
  PROPERTY_OPTIONAL_CHAIN,
  OPTIONAL_CALL,
  SWITCH,
  JSON_CALL,
  OBJECT_ASSIGN,
  OBJECT_FROM_ENTRIES,
  ARRAY_FROM,
  MATH_CALL,
  TEMPLATE_IN_EXPECTED_VALUE,
  CALL_PASSED_TO_EXPECT,
];

export const TEST_BODY_REMEDIES: readonly Remedy[] = [
  ...FORMS_IN_PAGE_ORDER.map((form) => form.remedy),
  PASSED_ON_FUNCTION,
  ...TEST_STEP_FORMS.map((form) => form.remedy),
  VALUE_BUILT_TWICE.remedy,
  PARTIAL_OBJECT_MATCH.remedy,
  ONE_TEST_CONSTANT.remedy,
];

export const TEST_BODY_FORMS: readonly TestBodyFormName[] = TEST_BODY_REMEDIES.map(
  (remedy) => remedy.form,
);

const PICKING_METHODS: readonly string[] = [
  "at",
  "every",
  "filter",
  "find",
  "findIndex",
  "findLast",
  "findLastIndex",
  "includes",
  "indexOf",
  "lastIndexOf",
  "some",
];
const COMPUTING_METHODS: readonly string[] = [
  "charAt",
  "charCodeAt",
  "codePointAt",
  "concat",
  "endsWith",
  "entries",
  "flat",
  "flatMap",
  "forEach",
  "join",
  "keys",
  "localeCompare",
  "map",
  "match",
  "matchAll",
  "normalize",
  "padEnd",
  "padStart",
  "reduce",
  "reduceRight",
  "repeat",
  "replace",
  "replaceAll",
  "search",
  "slice",
  "sort",
  "split",
  "startsWith",
  "substr",
  "substring",
  "toLocaleLowerCase",
  "toLocaleUpperCase",
  "toLowerCase",
  "toReversed",
  "toSorted",
  "toSpliced",
  "toUpperCase",
  "trim",
  "trimEnd",
  "trimStart",
  "values",
  "with",
];
const MUTATING_METHODS: readonly string[] = [
  "copyWithin",
  "fill",
  "pop",
  "push",
  "reverse",
  "shift",
  "splice",
  "unshift",
];

const NAMESPACE_CALLS: ReadonlyMap<string, TestBodyForm> = new Map([
  ["JSON.stringify", JSON_CALL],
  ["JSON.parse", JSON_CALL],
  ["Object.assign", OBJECT_ASSIGN],
  ["Object.fromEntries", OBJECT_FROM_ENTRIES],
  ["Array.from", ARRAY_FROM],
]);

const SHORT_CIRCUIT_TOKENS = (request: { readonly syntaxApi: SyntaxApi }): readonly number[] => [
  request.syntaxApi.SyntaxKind.QuestionQuestionToken,
  request.syntaxApi.SyntaxKind.BarBarToken,
  request.syntaxApi.SyntaxKind.AmpersandAmpersandToken,
  request.syntaxApi.SyntaxKind.QuestionQuestionEqualsToken,
  request.syntaxApi.SyntaxKind.BarBarEqualsToken,
  request.syntaxApi.SyntaxKind.AmpersandAmpersandEqualsToken,
];

type MockRecord = "calls" | "results" | "other";

const mockRecordNamed = (request: FormRequest): MockRecord => {
  const { syntaxApi, node } = request;
  const isMockProperty =
    syntaxApi.isPropertyAccessExpression(node) &&
    syntaxApi.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === "mock";
  if (!isMockProperty) return "other";
  if (node.name.text === "calls") return "calls";
  return node.name.text === "results" ? "results" : "other";
};

const mockRecordReading = (request: FormRequest): MockRecord => {
  const { syntaxApi, node } = request;
  const readsLastCall =
    syntaxApi.isPropertyAccessExpression(node) &&
    node.name.text === "lastCall" &&
    syntaxApi.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === "mock";
  if (readsLastCall) return "calls";
  return syntaxApi.isElementAccessExpression(node)
    ? mockRecordNamed({ syntaxApi, node: node.expression })
    : "other";
};

const statementForm = (request: FormRequest): TestBodyForm | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isIfStatement(node)) return BRANCHING;
  if (syntaxApi.isTryStatement(node)) return TRY_BLOCK;
  if (syntaxApi.isSwitchStatement(node)) return SWITCH;
  const isLet =
    syntaxApi.isVariableStatement(node) &&
    (node.declarationList.flags & syntaxApi.NodeFlags.Let) === syntaxApi.NodeFlags.Let;
  return isLet ? LET : undefined;
};

const methodForm = (request: { readonly name: string }): TestBodyForm | undefined => {
  if (PICKING_METHODS.includes(request.name)) return PICKING_METHOD;
  if (COMPUTING_METHODS.includes(request.name)) return COMPUTING_METHOD;
  return MUTATING_METHODS.includes(request.name) ? MUTATING_METHOD : undefined;
};

const namespaceForm = (
  request: FormRequest & { readonly name: string },
): TestBodyForm | undefined => {
  if (!request.syntaxApi.isIdentifier(request.node)) return undefined;
  if (request.node.text === "Math") return MATH_CALL;
  return NAMESPACE_CALLS.get(`${request.node.text}.${request.name}`);
};

type CallTarget = "own-api" | "built-in-or-library";

const BUILT_IN_NAMESPACES: readonly string[] = [
  "Array",
  "Atomics",
  "Buffer",
  "Date",
  "Intl",
  "JSON",
  "Map",
  "Math",
  "Number",
  "Object",
  "Promise",
  "Reflect",
  "Set",
  "String",
  "Symbol",
  "URL",
  "URLSearchParams",
  "console",
  "crypto",
  "globalThis",
  "performance",
  "process",
];

const MOST_ARGUMENTS: ReadonlyMap<string, number> = new Map([
  ...[
    "keys",
    "values",
    "entries",
    "pop",
    "shift",
    "reverse",
    "toReversed",
    "trim",
    "trimStart",
    "trimEnd",
    "toLowerCase",
    "toUpperCase",
  ].map((name): [string, number] => [name, 0]),
  ...[
    "join",
    "at",
    "charAt",
    "charCodeAt",
    "codePointAt",
    "flat",
    "sort",
    "toSorted",
    "repeat",
    "normalize",
    "toLocaleLowerCase",
    "toLocaleUpperCase",
    "match",
    "matchAll",
    "search",
  ].map((name): [string, number] => [name, 1]),
  ...[
    "split",
    "slice",
    "substring",
    "substr",
    "padStart",
    "padEnd",
    "startsWith",
    "endsWith",
    "replace",
    "replaceAll",
    "map",
    "filter",
    "find",
    "findIndex",
    "findLast",
    "findLastIndex",
    "every",
    "some",
    "forEach",
    "flatMap",
    "reduce",
    "reduceRight",
    "with",
  ].map((name): [string, number] => [name, 2]),
  ...["includes", "indexOf", "lastIndexOf", "copyWithin", "localeCompare"].map(
    (name): [string, number] => [name, 3],
  ),
  ["fill", 4],
]);

type ObjectPositions = { readonly from: number } | { readonly at: readonly number[] };

const CALLBACK_METHODS_TAKING_THIS: readonly string[] = [
  "every",
  "filter",
  "find",
  "findIndex",
  "findLast",
  "findLastIndex",
  "flatMap",
  "forEach",
  "map",
  "some",
];

const SYMBOL_PROTOCOL_METHODS: readonly string[] = [
  "match",
  "matchAll",
  "replace",
  "replaceAll",
  "search",
  "split",
];

const OBJECT_POSITIONS: ReadonlyMap<string, ObjectPositions> = new Map<string, ObjectPositions>([
  ...CALLBACK_METHODS_TAKING_THIS.map((name): [string, ObjectPositions] => [name, { at: [1] }]),
  ...SYMBOL_PROTOCOL_METHODS.map((name): [string, ObjectPositions] => [name, { at: [0] }]),
  ["includes", { at: [0] }],
  ["indexOf", { at: [0] }],
  ["lastIndexOf", { at: [0] }],
  ["fill", { at: [0] }],
  ["reduce", { at: [1] }],
  ["reduceRight", { at: [1] }],
  ["with", { at: [1] }],
  ["localeCompare", { at: [2] }],
  ["splice", { from: 2 }],
  ["toSpliced", { from: 2 }],
  ["push", { from: 0 }],
  ["unshift", { from: 0 }],
  ["concat", { from: 0 }],
]);

const objectFitsBuiltIn = (request: {
  readonly name: string;
  readonly position: number;
}): "fits" | "never-fits" => {
  const positions = OBJECT_POSITIONS.get(request.name);
  if (positions === undefined) return "never-fits";
  const fits =
    "from" in positions
      ? request.position >= positions.from
      : positions.at.includes(request.position);
  return fits ? "fits" : "never-fits";
};

const moduleTarget = (request: {
  readonly specifier: string;
  readonly readModuleOrigin: ReadModuleOrigin;
}): CallTarget =>
  request.readModuleOrigin({ specifier: request.specifier }) === "own"
    ? "own-api"
    : "built-in-or-library";

const loadedModuleOf = (request: FormRequest): string | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const loads =
    node.expression.kind === syntaxApi.SyntaxKind.ImportKeyword ||
    (syntaxApi.isIdentifier(node.expression) && node.expression.text === "require");
  const [specifier] = node.arguments;
  return loads && specifier !== undefined && syntaxApi.isStringLiteralLike(specifier)
    ? specifier.text
    : undefined;
};

const importedModuleSpecifier = (request: FormRequest): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isImportEqualsDeclaration(node)) {
    const reference = node.moduleReference;
    return syntaxApi.isExternalModuleReference(reference) ? reference.expression : undefined;
  }
  if (syntaxApi.isImportClause(node)) return node.parent.moduleSpecifier;
  if (syntaxApi.isNamespaceImport(node)) return node.parent.parent.moduleSpecifier;
  return syntaxApi.isImportSpecifier(node) ? node.parent.parent.parent.moduleSpecifier : undefined;
};

type OriginRequest = BodyRequest & { readonly visited: readonly SyntaxNode[] };

const declarationTarget = (request: OriginRequest): CallTarget => {
  const { syntaxApi, readModuleOrigin, node } = request;
  if (syntaxApi.isBindingElement(node))
    return declarationTarget({ ...request, node: node.parent.parent });
  const specifier = importedModuleSpecifier(request);
  if (specifier !== undefined && syntaxApi.isStringLiteralLike(specifier))
    return moduleTarget({ specifier: specifier.text, readModuleOrigin });
  if (!syntaxApi.isVariableDeclaration(node) || node.initializer === undefined) return "own-api";
  return mapNodeToCallTarget({ ...request, node: node.initializer });
};

const nameTarget = (request: OriginRequest & { readonly node: Identifier }): CallTarget => {
  const { declarationsOf, node, visited } = request;
  const declarations = declarationsOf(node);
  if (declarations.length === 0) {
    return BUILT_IN_NAMESPACES.includes(node.text) ? "built-in-or-library" : "own-api";
  }
  const fromLibrary = declarations.some(
    (declaration) =>
      !visited.includes(declaration) &&
      declarationTarget({
        ...request,
        node: declaration,
        visited: [...visited, declaration],
      }) === "built-in-or-library",
  );
  return fromLibrary ? "built-in-or-library" : "own-api";
};

const memberTarget = (request: OriginRequest & { readonly member: SyntaxNode }): CallTarget => {
  const { syntaxApi, member } = request;
  if (syntaxApi.isShorthandPropertyAssignment(member)) {
    return nameTarget({ ...request, node: member.name });
  }
  return syntaxApi.isPropertyAssignment(member)
    ? mapNodeToCallTarget({ ...request, node: member.initializer })
    : "own-api";
};

const heldMembersNamed = (
  request: FormRequest & {
    readonly declarationsOf: DeclarationsOf;
    readonly member: string;
  },
): readonly SyntaxNode[] => {
  const { syntaxApi, declarationsOf, node, member } = request;
  return declarationsOf(node).flatMap((declaration) => {
    if (!syntaxApi.isVariableDeclaration(declaration) || !syntaxApi.isIdentifier(declaration.name))
      return [];
    const { initializer } = declaration;
    if (initializer === undefined || !syntaxApi.isObjectLiteralExpression(initializer)) return [];
    return initializer.properties.filter(
      (property) =>
        property.name !== undefined &&
        syntaxApi.isIdentifier(property.name) &&
        property.name.text === member,
    );
  });
};

const heldValueTarget = (request: OriginRequest): CallTarget | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isPropertyAccessExpression(node) || !syntaxApi.isIdentifier(node.expression))
    return undefined;
  const members = heldMembersNamed({
    ...request,
    node: node.expression,
    member: node.name.text,
  });
  if (members.length === 0) return undefined;
  const fromLibrary = members.some(
    (member) => memberTarget({ ...request, member }) === "built-in-or-library",
  );
  return fromLibrary ? "built-in-or-library" : "own-api";
};

const mapNodeToCallTarget = (request: OriginRequest): CallTarget => {
  const { syntaxApi, readModuleOrigin, node } = request;
  const loadedModule = loadedModuleOf({ syntaxApi, node });
  if (loadedModule !== undefined)
    return moduleTarget({ specifier: loadedModule, readModuleOrigin });
  const held = heldValueTarget(request);
  if (held !== undefined) return held;
  if (syntaxApi.isIdentifier(node)) return nameTarget({ ...request, node });
  if (
    syntaxApi.isStringLiteralLike(node) ||
    syntaxApi.isArrayLiteralExpression(node) ||
    syntaxApi.isTemplateExpression(node)
  ) {
    return "built-in-or-library";
  }
  const satisfied = findSatisfiesOperand({ syntaxApi, node });
  if (satisfied !== undefined) return mapNodeToCallTarget({ ...request, node: satisfied });
  const isChain =
    syntaxApi.isPropertyAccessExpression(node) ||
    syntaxApi.isElementAccessExpression(node) ||
    syntaxApi.isCallExpression(node) ||
    syntaxApi.isParenthesizedExpression(node) ||
    syntaxApi.isNonNullExpression(node) ||
    syntaxApi.isAwaitExpression(node) ||
    syntaxApi.isAsExpression(node);
  return isChain ? mapNodeToCallTarget({ ...request, node: node.expression }) : "own-api";
};

const argumentsTarget = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly call: CallExpression;
  readonly name: string;
}): CallTarget => {
  const { syntaxApi, call, name } = request;
  if (call.arguments.some((argument) => syntaxApi.isSpreadElement(argument)))
    return "built-in-or-library";
  const mostArguments = MOST_ARGUMENTS.get(name);
  if (mostArguments !== undefined && call.arguments.length > mostArguments) return "own-api";
  const objectNoBuiltInTakes = call.arguments.some(
    (argument, position) =>
      syntaxApi.isObjectLiteralExpression(argument) &&
      objectFitsBuiltIn({ name, position }) === "never-fits",
  );
  return objectNoBuiltInTakes ? "own-api" : "built-in-or-library";
};

const callTargetOf = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly declarationsOf: DeclarationsOf;
  readonly readModuleOrigin: ReadModuleOrigin;
  readonly call: CallExpression;
  readonly method: PropertyAccessExpression;
}): CallTarget => {
  const { syntaxApi, declarationsOf, readModuleOrigin, call, method } = request;
  const target = mapNodeToCallTarget({
    syntaxApi,
    declarationsOf,
    readModuleOrigin,
    node: method.expression,
    visited: [],
  });
  if (target === "built-in-or-library") return "built-in-or-library";
  return argumentsTarget({ syntaxApi, call, name: method.name.text });
};

const listedMethodForm = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly declarationsOf: DeclarationsOf;
  readonly readModuleOrigin: ReadModuleOrigin;
  readonly call: CallExpression;
  readonly method: PropertyAccessExpression;
}): TestBodyForm | undefined => {
  const form = methodForm({ name: request.method.name.text });
  if (form === undefined) return undefined;
  return callTargetOf(request) === "own-api" ? undefined : form;
};

const callForm = (request: BodyRequest): TestBodyForm | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  const calledForm = syntaxApi.isPropertyAccessExpression(node.expression)
    ? (listedMethodForm({
        ...request,
        call: node,
        method: node.expression,
      }) ??
      namespaceForm({
        syntaxApi,
        node: node.expression.expression,
        name: node.expression.name.text,
      }))
    : undefined;
  return calledForm ?? (node.questionDotToken === undefined ? undefined : OPTIONAL_CALL);
};

const optionalChainForm = (request: FormRequest): TestBodyForm | undefined => {
  const { syntaxApi, node } = request;
  const isOptionalAccess =
    (syntaxApi.isPropertyAccessExpression(node) || syntaxApi.isElementAccessExpression(node)) &&
    node.questionDotToken !== undefined;
  if (!isOptionalAccess) return undefined;
  const mockRecord = mockRecordReading({ syntaxApi, node: node.expression });
  if (mockRecord === "calls") return MOCK_CALL_OPTIONAL_CHAIN;
  if (mockRecord === "results") return MOCK_RESULT_OPTIONAL_CHAIN;
  return syntaxApi.isElementAccessExpression(node.expression)
    ? INDEXED_OPTIONAL_CHAIN
    : PROPERTY_OPTIONAL_CHAIN;
};

type ExpectedValue = "built-from-a-template" | "written-out";

type ConstTracing = "follows-consts" | "stops-at-names";

type AssertionPart = "expect-chain" | "asymmetric-matcher" | "other";

const EXPECT_CHAIN_STARTERS: readonly string[] = ["soft", "poll"];

const COMPARING_ASSERTS: ReadonlySet<string> = new Set([
  "deepEqual",
  "deepInclude",
  "deepNestedInclude",
  "deepOwnInclude",
  "deepStrictEqual",
  "doesNotMatch",
  "equal",
  "include",
  "includeDeepMembers",
  "includeDeepOrderedMembers",
  "includeMembers",
  "includeOrderedMembers",
  "match",
  "nestedInclude",
  "notDeepEqual",
  "notDeepInclude",
  "notDeepNestedInclude",
  "notDeepOwnInclude",
  "notDeepStrictEqual",
  "notEqual",
  "notInclude",
  "notIncludeDeepMembers",
  "notIncludeDeepOrderedMembers",
  "notIncludeMembers",
  "notIncludeOrderedMembers",
  "notMatch",
  "notNestedInclude",
  "notOwnInclude",
  "notSameDeepMembers",
  "notSameDeepOrderedMembers",
  "notSameMembers",
  "notSameOrderedMembers",
  "notStrictEqual",
  "oneOf",
  "ownInclude",
  "partialDeepStrictEqual",
  "rejects",
  "sameDeepMembers",
  "sameDeepOrderedMembers",
  "sameMembers",
  "sameOrderedMembers",
  "strictEqual",
  "throws",
]);

const PROPERTY_VALUE_ASSERTS: ReadonlySet<string> = new Set([
  "deepNestedPropertyVal",
  "deepPropertyVal",
  "nestedPropertyVal",
  "notDeepNestedPropertyVal",
  "notDeepPropertyVal",
  "notNestedPropertyVal",
  "notPropertyVal",
  "propertyVal",
]);

type ExpectedPosition = "expected" | "property-value" | "elsewhere";

const mapNodeToAssertionPart = (request: FormRequest): AssertionPart => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isPropertyAccessExpression(node))
    return mapNodeToAssertionPart({ syntaxApi, node: node.expression }) === "expect-chain"
      ? "expect-chain"
      : "other";
  if (!syntaxApi.isCallExpression(node)) return "other";
  const callee = node.expression;
  if (syntaxApi.isIdentifier(callee) && callee.text === "expect") return "expect-chain";
  if (
    !syntaxApi.isPropertyAccessExpression(callee) ||
    !syntaxApi.isIdentifier(callee.expression) ||
    callee.expression.text !== "expect"
  )
    return "other";
  return EXPECT_CHAIN_STARTERS.includes(callee.name.text) ? "expect-chain" : "asymmetric-matcher";
};

const mapArgumentToExpectedPosition = (request: FormRequest): ExpectedPosition => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isSourceFile(node)) return "elsewhere";
  const call = node.parent;
  if (!syntaxApi.isCallExpression(call) || !syntaxApi.isPropertyAccessExpression(call.expression))
    return "elsewhere";
  const position = call.arguments.findIndex((argument) => argument === node);
  if (position < 0) return "elsewhere";
  const receiver = call.expression.expression;
  if (mapNodeToAssertionPart({ syntaxApi, node: receiver }) === "expect-chain") return "expected";
  if (!syntaxApi.isIdentifier(receiver) || receiver.text !== "assert") return "elsewhere";
  const assertName = call.expression.name.text;
  if (COMPARING_ASSERTS.has(assertName) && position === 1) return "expected";
  return PROPERTY_VALUE_ASSERTS.has(assertName) && position === 2 ? "property-value" : "elsewhere";
};

const mapConstToExpectedValue = (request: BodyRequest): ExpectedValue => {
  const held = request.declarationsOf(request.node).some(
    (declaration) =>
      request.syntaxApi.isVariableDeclaration(declaration) &&
      (declaration.parent.flags & request.syntaxApi.NodeFlags.Const) ===
        request.syntaxApi.NodeFlags.Const &&
      declaration.initializer !== undefined &&
      mapNodeToExpectedValue({
        ...request,
        node: declaration.initializer,
        tracing: "stops-at-names",
      }) === "built-from-a-template",
  );
  return held ? "built-from-a-template" : "written-out";
};

const mapWrapperToExpression = (request: FormRequest): SyntaxNode | undefined => {
  const { syntaxApi, node } = request;
  const satisfied = findSatisfiesOperand({ syntaxApi, node });
  if (satisfied !== undefined) return satisfied;
  const wraps =
    syntaxApi.isParenthesizedExpression(node) ||
    syntaxApi.isAsExpression(node) ||
    syntaxApi.isNonNullExpression(node) ||
    syntaxApi.isSpreadElement(node) ||
    syntaxApi.isSpreadAssignment(node);
  return wraps ? node.expression : undefined;
};

const mapNodeToExpectedValue = (
  request: BodyRequest & { readonly tracing: ConstTracing },
): ExpectedValue => {
  const { syntaxApi, node } = request;
  const mapChild = (child: SyntaxNode): ExpectedValue =>
    mapNodeToExpectedValue({ ...request, node: child });
  const mapChildren = (children: readonly SyntaxNode[]): ExpectedValue =>
    children.some((child) => mapChild(child) === "built-from-a-template")
      ? "built-from-a-template"
      : "written-out";
  if (syntaxApi.isTemplateExpression(node)) return "built-from-a-template";
  if (syntaxApi.isTaggedTemplateExpression(node))
    return syntaxApi.isTemplateExpression(node.template) ? "built-from-a-template" : "written-out";
  const wrapped = mapWrapperToExpression({ syntaxApi, node });
  if (wrapped !== undefined) return mapChild(wrapped);
  if (syntaxApi.isArrayLiteralExpression(node)) return mapChildren(node.elements);
  if (syntaxApi.isObjectLiteralExpression(node)) return mapChildren(node.properties);
  if (syntaxApi.isPropertyAssignment(node)) return mapChild(node.initializer);
  if (
    syntaxApi.isCallExpression(node) &&
    mapNodeToAssertionPart({ syntaxApi, node }) === "asymmetric-matcher"
  )
    return mapChildren(node.arguments);
  if (syntaxApi.isShorthandPropertyAssignment(node) && request.tracing === "follows-consts")
    return mapConstToExpectedValue({ ...request, node: node.name });
  return syntaxApi.isIdentifier(node) && request.tracing === "follows-consts"
    ? mapConstToExpectedValue(request)
    : "written-out";
};

const findExpectedValueForm = (request: BodyRequest): TestBodyForm | undefined => {
  const position = mapArgumentToExpectedPosition(request);
  if (position === "elsewhere") return undefined;
  if (mapNodeToExpectedValue({ ...request, tracing: "follows-consts" }) === "written-out")
    return undefined;
  return position === "property-value" ? TEMPLATE_IN_A_PROPERTY_VALUE : TEMPLATE_IN_EXPECTED_VALUE;
};

type NestedCall = "a-call" | "none";

const findNestedCall = (request: FormRequest): NestedCall => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isFunctionLike(node))
    return node.name !== undefined && syntaxApi.isComputedPropertyName(node.name)
      ? findNestedCall({ syntaxApi, node: node.name })
      : "none";
  if (syntaxApi.isCallExpression(node)) return "a-call";
  const call = syntaxApi.forEachChild(node, (child) =>
    findNestedCall({ syntaxApi, node: child }) === "a-call" ? child : undefined,
  );
  return call === undefined ? "none" : "a-call";
};

type ActedValue = "a-call" | "a-call-inside-the-value" | "a-value";

const mapActualToActedValue = (request: FormRequest): ActedValue => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isCallExpression(node)) return "a-call";
  const inner = syntaxApi.isAwaitExpression(node)
    ? node.expression
    : mapWrapperToExpression({ syntaxApi, node });
  if (inner !== undefined) return mapActualToActedValue({ syntaxApi, node: inner });
  return findNestedCall(request) === "a-call" ? "a-call-inside-the-value" : "a-value";
};

const ASSERTED_CALL_FORMS: Readonly<Record<ActedValue, TestBodyForm | undefined>> = {
  "a-call": CALL_PASSED_TO_EXPECT,
  "a-call-inside-the-value": CALL_INSIDE_THE_VALUE_PASSED_TO_EXPECT,
  "a-value": undefined,
};

const findAssertedCallForm = (request: FormRequest): TestBodyForm | undefined => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return undefined;
  if (mapNodeToAssertionPart(request) !== "expect-chain") return undefined;
  const [actual] = node.arguments;
  if (actual === undefined) return undefined;
  return ASSERTED_CALL_FORMS[mapActualToActedValue({ syntaxApi, node: actual })];
};

const expressionForm = (request: BodyRequest): TestBodyForm | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isConditionalExpression(node)) return TERNARY;
  if (
    syntaxApi.isBinaryExpression(node) &&
    SHORT_CIRCUIT_TOKENS({ syntaxApi }).includes(node.operatorToken.kind)
  ) {
    return SHORT_CIRCUIT;
  }
  return (
    callForm(request) ??
    optionalChainForm(request) ??
    findExpectedValueForm(request) ??
    findAssertedCallForm(request)
  );
};

type Enclosure = "passed-on-function" | "elsewhere";

const IMPLEMENTATION_TAKERS: readonly string[] = ["mockImplementation", "mockImplementationOnce"];
const TEST_REGISTRATION: ReadonlySet<string> = new Set([
  "it",
  "test",
  "describe",
  "suite",
  "beforeAll",
  "beforeEach",
  "afterEach",
  "afterAll",
]);

const takesImplementation = (request: FormRequest): "takes" | "other" => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isCallExpression(node)) return "other";
  const callee = node.expression;
  if (!syntaxApi.isPropertyAccessExpression(callee)) return "other";
  const isViFn =
    callee.name.text === "fn" &&
    syntaxApi.isIdentifier(callee.expression) &&
    callee.expression.text === "vi";
  return isViFn || IMPLEMENTATION_TAKERS.includes(callee.name.text) ? "takes" : "other";
};

const enclosingFunctionOf = (request: FormRequest): SyntaxNode | undefined => {
  if (request.syntaxApi.isSourceFile(request.node)) return undefined;
  if (request.syntaxApi.isFunctionLike(request.node)) return request.node;
  return enclosingFunctionOf({ syntaxApi: request.syntaxApi, node: request.node.parent });
};

const findDirectCallbackEnclosure = (request: FormRequest): Enclosure => {
  const { syntaxApi, node } = request;
  if (
    !syntaxApi.isCallExpression(node) ||
    !syntaxApi.isIdentifier(node.expression) ||
    TEST_REGISTRATION.has(node.expression.text)
  ) {
    return "elsewhere";
  }
  const enclosing = enclosingFunctionOf({ syntaxApi, node: node.parent });
  if (enclosing === undefined) return "passed-on-function";
  const registration = enclosing.parent;
  return syntaxApi.isCallExpression(registration) &&
    syntaxApi.isIdentifier(registration.expression) &&
    TEST_REGISTRATION.has(registration.expression.text)
    ? "passed-on-function"
    : "elsewhere";
};

const enclosureOf = (request: FormRequest): Enclosure => {
  const { syntaxApi } = request;
  const enclosing = enclosingFunctionOf({ syntaxApi, node: request.node.parent });
  if (enclosing === undefined) return "elsewhere";
  const holder = syntaxApi.isPropertyAssignment(enclosing.parent)
    ? enclosing.parent.parent
    : enclosing.parent;
  const passedOn =
    syntaxApi.isObjectLiteralExpression(holder) ||
    takesImplementation({ syntaxApi, node: holder }) === "takes" ||
    findDirectCallbackEnclosure({ syntaxApi, node: holder }) === "passed-on-function";
  return passedOn ? "passed-on-function" : "elsewhere";
};

export const testBodyFormOf = (request: BodyRequest): TestBodyForm | undefined => {
  const form = statementForm(request) ?? expressionForm(request);
  if (form === undefined || form.describes === "an-assertion-shape") return form;
  return enclosureOf(request) === "passed-on-function"
    ? { ...form, remedy: PASSED_ON_FUNCTION }
    : form;
};

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, repository, syntaxApi }) => {
    const readModuleOriginInRepository = createModuleOriginReader({ repository, syntaxApi });
    return {
      outcome: "ok",
      value: {
        createFileCheck: ({ file }) => {
          const readModuleOrigin: ReadModuleOrigin = ({ specifier }) =>
            readModuleOriginInRepository({ file, specifier });
          return {
            outcome: "ok",
            value: {
              kind: "syntax",
              createObservers: ({ sourceFile, createAnchor }) => {
                const hits: PieceHit[] = [];
                const declarationsOf = sourceValueLookupOf({ syntaxApi, sourceFile });
                const readReaders = createConstantReadLookup({ syntaxApi, sourceFile });
                return {
                  readNode: ({ node }) => {
                    const forms = [
                      testBodyFormOf({ syntaxApi, declarationsOf, readModuleOrigin, node }),
                      findTestStepForm({ syntaxApi, node }),
                      findValueBuiltTwiceForm({ syntaxApi, node }),
                      findPartialMatchForm({ syntaxApi, node }),
                      findOneTestConstantForm({ syntaxApi, node, readReaders }),
                    ];
                    forms.forEach((form) => {
                      if (form === undefined) return;
                      const binding = bindings.find(
                        ({ address, forms: boundForms, edition }) =>
                          boundForms?.[form.remedy.form] === address &&
                          mapEditionToReach({ edition, introducedIn: form.introducedIn }) ===
                            "reached",
                      );
                      if (binding === undefined) return;
                      const position = node.getStart(sourceFile);
                      const anchor = createAnchor({ position });
                      const snippet = sourceSnippetAt({ source: sourceFile.text, position });
                      hits.push({ check: binding.address, anchor, snippet, remedy: form.remedy });
                    });
                  },
                  readHits: () => hits,
                };
              },
            },
          };
        },
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};
