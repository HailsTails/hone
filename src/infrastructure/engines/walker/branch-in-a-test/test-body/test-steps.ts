import type { Identifier, SyntaxApi, SyntaxNode } from "../../runner/toolchain/typescript-parse.ts";
import type { TestBodyForm } from "./test-body-logic.ts";

type StepRequest = { readonly syntaxApi: SyntaxApi; readonly node: SyntaxNode };

type StepKind = "an-expect" | "an-assert" | "a-read" | "a-step";

type Work = "work" | "none";

type Gap = "blank-line" | "touching";

type Linking = "linked" | "independent";

const TEST_NAMES: ReadonlySet<string> = new Set(["it", "test"]);

const SETUP_MEMBERS_OF_EXPECT: ReadonlySet<string> = new Set([
  "assertions",
  "hasAssertions",
  "extend",
  "addSnapshotSerializer",
  "addEqualityTesters",
]);

const ASSERTION_STRAIGHT_AFTER_A_STEP: TestBodyForm = {
  introducedIn: "1",
  describes: "an-assertion-shape",
  remedy: {
    fix: "The assertion runs straight on from the act, so the reader cannot see where acting stops. Put a blank line before the first assertion.",
    form: "an-assertion-straight-after-a-step",
  },
};

const ARRANGE_AND_ACT_IN_ONE_PARAGRAPH: TestBodyForm = {
  introducedIn: "1",
  describes: "an-assertion-shape",
  remedy: {
    fix: "Arrange and act read as one step. Put a blank line between the input the test writes out and the act that uses it.",
    form: "arrange-and-act-in-one-paragraph",
  },
};

const STEP_AFTER_THE_FIRST_ASSERTION: TestBodyForm = {
  introducedIn: "1",
  describes: "an-assertion-shape",
  remedy: {
    fix: "A step after an assertion makes the test prove things in turn. Bind every result before the first assertion, or give the later act its own test.",
    form: "a-step-after-the-first-assertion",
  },
};

export const TEST_STEP_FORMS: readonly TestBodyForm[] = [
  ASSERTION_STRAIGHT_AFTER_A_STEP,
  ARRANGE_AND_ACT_IN_ONE_PARAGRAPH,
  STEP_AFTER_THE_FIRST_ASSERTION,
];

const mapExpressionToRoot = (request: StepRequest): SyntaxNode => {
  const { syntaxApi, node } = request;
  const inner =
    syntaxApi.isAwaitExpression(node) ||
    syntaxApi.isParenthesizedExpression(node) ||
    syntaxApi.isCallExpression(node) ||
    syntaxApi.isPropertyAccessExpression(node) ||
    syntaxApi.isElementAccessExpression(node)
      ? node.expression
      : undefined;
  return inner === undefined ? node : mapExpressionToRoot({ syntaxApi, node: inner });
};

const mapCallToSetupOfExpect = (request: StepRequest): "setup" | "other" => {
  const { syntaxApi, node } = request;
  const call = syntaxApi.isAwaitExpression(node) ? node.expression : node;
  if (!syntaxApi.isCallExpression(call)) return "other";
  const callee = call.expression;
  return syntaxApi.isPropertyAccessExpression(callee) &&
    syntaxApi.isIdentifier(callee.expression) &&
    callee.expression.text === "expect" &&
    SETUP_MEMBERS_OF_EXPECT.has(callee.name.text)
    ? "setup"
    : "other";
};

const findWork = (request: StepRequest): Work => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isFunctionLike(node)) return "none";
  const works =
    syntaxApi.isCallExpression(node) ||
    syntaxApi.isNewExpression(node) ||
    syntaxApi.isAwaitExpression(node) ||
    syntaxApi.isTaggedTemplateExpression(node);
  if (works) return "work";
  const child = syntaxApi.forEachChild(node, (inner) =>
    findWork({ syntaxApi, node: inner }) === "work" ? inner : undefined,
  );
  return child === undefined ? "none" : "work";
};

const mapStatementToStepKind = (request: StepRequest): StepKind => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isVariableStatement(node))
    return findWork(request) === "none" ? "a-read" : "a-step";
  if (!syntaxApi.isExpressionStatement(node)) return "a-step";
  const root = mapExpressionToRoot({ syntaxApi, node: node.expression });
  if (!syntaxApi.isIdentifier(root)) return "a-step";
  if (root.text === "assert") return "an-assert";
  if (root.text !== "expect") return "a-step";
  return mapCallToSetupOfExpect({ syntaxApi, node: node.expression }) === "setup"
    ? "a-step"
    : "an-expect";
};

const mapCalleeToTestName = (request: StepRequest): string | undefined => {
  const root = mapExpressionToRoot(request);
  return request.syntaxApi.isIdentifier(root) ? root.text : undefined;
};

const mapStatementToTestStatements = (request: StepRequest): readonly SyntaxNode[] | undefined => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isSourceFile(node)) return undefined;
  const block = node.parent;
  if (!syntaxApi.isBlock(block)) return undefined;
  const callback = block.parent;
  if (!syntaxApi.isArrowFunction(callback) && !syntaxApi.isFunctionExpression(callback))
    return undefined;
  const registration = callback.parent;
  if (!syntaxApi.isCallExpression(registration)) return undefined;
  const name = mapCalleeToTestName({ syntaxApi, node: registration.expression });
  return name !== undefined && TEST_NAMES.has(name) ? block.statements : undefined;
};

const mapNeighboursToGap = (request: {
  readonly before: SyntaxNode;
  readonly after: SyntaxNode;
}): Gap => {
  const between = request.before
    .getSourceFile()
    .text.slice(request.before.end, request.after.getStart());
  return /\n[ \t]*\r?\n/.test(between) ? "blank-line" : "touching";
};

const mapExpectToAssertionStart = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly statements: readonly SyntaxNode[];
  readonly position: number;
}): number => {
  const { syntaxApi, statements, position } = request;
  const previous = position > 0 ? statements.at(position - 1) : undefined;
  const current = statements.at(position);
  if (previous === undefined || current === undefined) return position;
  const previousKind = mapStatementToStepKind({ syntaxApi, node: previous });
  const joinsTheAssertion =
    (previousKind === "an-assert" || previousKind === "a-read") &&
    mapNeighboursToGap({ before: previous, after: current }) === "touching";
  return joinsTheAssertion
    ? mapExpectToAssertionStart({ ...request, position: position - 1 })
    : position;
};

const mapIdentifierToRole = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: Identifier;
}): "a-read" | "a-label" => {
  const { syntaxApi, node } = request;
  const parent = node.parent;
  const memberName = syntaxApi.isPropertyAccessExpression(parent) && parent.name === node;
  const key = syntaxApi.isPropertyAssignment(parent) && parent.name === node;
  const bindingKey = syntaxApi.isBindingElement(parent) && parent.propertyName === node;
  return memberName || key || bindingKey ? "a-label" : "a-read";
};

const mapNodeToReadNames = (request: StepRequest): readonly string[] => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isTypeNode(node)) return [];
  if (syntaxApi.isAwaitExpression(node) && syntaxApi.isIdentifier(node.expression)) return [];
  if (syntaxApi.isIdentifier(node))
    return mapIdentifierToRole({ syntaxApi, node }) === "a-read" ? [node.text] : [];
  return node.getChildren().flatMap((child) => mapNodeToReadNames({ syntaxApi, node: child }));
};

const mapBindingToNames = (request: StepRequest): readonly string[] => {
  const { syntaxApi, node } = request;
  if (syntaxApi.isIdentifier(node)) return [node.text];
  if (!syntaxApi.isObjectBindingPattern(node) && !syntaxApi.isArrayBindingPattern(node)) return [];
  return node.elements.flatMap((element) =>
    syntaxApi.isBindingElement(element) ? mapBindingToNames({ syntaxApi, node: element.name }) : [],
  );
};

const mapStatementToDeclaredNames = (request: StepRequest): readonly string[] => {
  const { syntaxApi, node } = request;
  if (!syntaxApi.isVariableStatement(node)) return [];
  return node.declarationList.declarations.flatMap((declaration) =>
    mapBindingToNames({ syntaxApi, node: declaration.name }),
  );
};

const mapStepsToLinking = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly steps: readonly SyntaxNode[];
}): Linking => {
  const { syntaxApi, steps } = request;
  const linked = steps.some((step, position) => {
    if (mapStatementToStepKind({ syntaxApi, node: step }) !== "a-step") return false;
    const read = new Set(mapNodeToReadNames({ syntaxApi, node: step }));
    return steps
      .slice(0, position)
      .some((earlier) =>
        mapStatementToDeclaredNames({ syntaxApi, node: earlier }).some((name) => read.has(name)),
      );
  });
  return linked ? "linked" : "independent";
};

const mapStepsToParagraphs = (steps: readonly SyntaxNode[]): "one" | "several" =>
  steps.some((step, position) => {
    const next = steps.at(position + 1);
    return next !== undefined && mapNeighboursToGap({ before: step, after: next }) === "blank-line";
  })
    ? "several"
    : "one";

const mapAssertionToForm = (request: {
  readonly node: SyntaxNode;
  readonly steps: readonly SyntaxNode[];
}): TestBodyForm | undefined => {
  const lastStep = request.steps.at(-1);
  return lastStep !== undefined &&
    mapNeighboursToGap({ before: lastStep, after: request.node }) === "touching"
    ? ASSERTION_STRAIGHT_AFTER_A_STEP
    : undefined;
};

const mapStepsToForm = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly steps: readonly SyntaxNode[];
}): TestBodyForm | undefined =>
  request.steps.length >= 2 &&
  mapStepsToParagraphs(request.steps) === "one" &&
  mapStepsToLinking(request) === "linked"
    ? ARRANGE_AND_ACT_IN_ONE_PARAGRAPH
    : undefined;

export const findTestStepForm = (request: StepRequest): TestBodyForm | undefined => {
  const { syntaxApi, node } = request;
  const statements = mapStatementToTestStatements(request);
  if (statements === undefined) return undefined;
  const firstExpect = statements.findIndex(
    (statement) => mapStatementToStepKind({ syntaxApi, node: statement }) === "an-expect",
  );
  if (firstExpect < 0) return undefined;
  const start = mapExpectToAssertionStart({ syntaxApi, statements, position: firstExpect });
  const steps = statements.slice(0, start);
  const assertion = statements.slice(start);
  if (node === assertion.at(0)) return mapAssertionToForm({ node, steps });
  if (node === steps.at(0)) return mapStepsToForm({ syntaxApi, steps });
  const firstLaterStep = assertion.find(
    (statement) => mapStatementToStepKind({ syntaxApi, node: statement }) === "a-step",
  );
  return firstLaterStep === node ? STEP_AFTER_THE_FIRST_ASSERTION : undefined;
};
