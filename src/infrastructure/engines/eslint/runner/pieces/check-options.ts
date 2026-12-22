import {
  type AssertionOperandCheck,
  type CheckOptionBinding,
  type HoneCheckOptions,
  nonNullAssertionMessage,
} from "../../../../../domain/rule-set/check-options.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import type {
  EslintPieceSettings,
  RuleOptions,
} from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { ruleOptionsOf } from "../../../protocol/plugin-settings/rule-options.ts";
import {
  typescriptEslintClassOptions,
  typescriptEslintNamingOptions,
} from "../../../protocol/plugin-settings/typescript-eslint-options.ts";

const ASSERTIONS = ":matches(TSAsExpression, TSTypeAssertion, TSNonNullExpression)";

const matchAny = (...selectors: readonly string[]): string => `:matches(${selectors.join(", ")})`;

const matchField = (selector: string, field: string): string => `:has(> ${selector}.${field})`;

const matchAssertionOperand = (selector: string): string =>
  matchAny(selector, `${ASSERTIONS}:has(${selector}.expression:not(:not(${ASSERTIONS}) *))`);

const matchIdentifier = (name: string): string => `Identifier[name='${name}']`;

const matchNames = (names: readonly string[]): string => `/^(?:${names.join("|")})$/`;

const matchDotMember = (propertyName: string): string =>
  `MemberExpression[computed=false][property.type='Identifier'][property.name=${propertyName}]`;

const matchNamedMember = (dot: string, name: string): string =>
  `MemberExpression${matchAny(
    `[computed=false]${dot}`,
    `[computed=true][property.value=${name}]`,
    `[computed=true][property.quasis.length=1][property.quasis.0.value.cooked=${name}]`,
  )}`;

const matchReceiver = (name: string): string =>
  matchField(matchAssertionOperand(matchIdentifier(name)), "object");

const matchCallee = (member: string): string => matchField(matchAssertionOperand(member), "callee");

const VI = matchReceiver("vi");
const JEST = matchReceiver("jest");
const STUB_NAMES = matchNames(["stubGlobal", "stubEnv"]);
const ENVIRONMENT = matchNamedMember("[property.name='env']", "'env'") + matchReceiver("process");
const ENVIRONMENT_TARGET = matchAssertionOperand(
  matchAny(
    ENVIRONMENT,
    `MemberExpression${matchField(matchAssertionOperand(ENVIRONMENT), "object")}`,
  ),
);

const MODULE_MOCK_CALL = `CallExpression${matchAny(
  matchCallee(matchDotMember("'mock'") + VI),
  matchCallee(matchDotMember(matchNames(["mock", "doMock", "unstable_mockModule"])) + JEST),
  matchCallee(
    matchNamedMember(`[property.type='Identifier'][property.name=${STUB_NAMES}]`, STUB_NAMES) + VI,
  ),
)}`;

const matchFactory = (receiver: string): string =>
  `[arguments.length>0]${matchCallee(matchDotMember("'fn'") + receiver)}`;

const ASSERTED_VI_FACTORY = matchFactory(VI);
const STUB_IMPLEMENTATION = `CallExpression${matchAny(
  matchCallee(matchDotMember("'mockImplementation'")),
  ASSERTED_VI_FACTORY,
  matchFactory(JEST),
)}`;

const HOOK_NAMES = matchNames(["beforeAll", "beforeEach", "afterEach", "afterAll"]);
const ANSWER_NAMES = matchNames([
  "mockReturnValue",
  "mockReturnValueOnce",
  "mockResolvedValue",
  "mockResolvedValueOnce",
  "mockRejectedValue",
  "mockRejectedValueOnce",
  "mockImplementation",
  "mockImplementationOnce",
  "mockReturnThis",
]);
const HOOK_ANSWER = `CallExpression[callee.type='Identifier'][callee.name=${HOOK_NAMES}] > :first-child CallExpression${matchAny(
  matchCallee(matchDotMember(ANSWER_NAMES)),
  ASSERTED_VI_FACTORY,
)}`;

const ASSERTION_OPERAND_SELECTORS: Readonly<Record<AssertionOperandCheck, readonly string[]>> = {
  "module-mock-call": [
    MODULE_MOCK_CALL,
    `AssignmentExpression${matchField(ENVIRONMENT_TARGET, "left")}`,
    `UpdateExpression${matchField(ENVIRONMENT_TARGET, "argument")}`,
    `UnaryExpression[operator='delete']${matchField(
      matchAny(
        ENVIRONMENT_TARGET,
        `ChainExpression${matchField(ENVIRONMENT_TARGET, "expression")}`,
      ),
      "argument",
    )}`,
  ],
  "stub-implementation": [STUB_IMPLEMENTATION],
  "hook-answer": [HOOK_ANSWER],
};

const eslintArguments = (options: HoneCheckOptions): RuleOptions => {
  switch (options.kind) {
    case "assertion-operands":
      return ASSERTION_OPERAND_SELECTORS[options.check];
    case "parameter-count":
      return [{ max: options.maximumSlots, countVoidThis: options.voidReceiver === "count" }];
    case "parameter-reassignment":
      return [{ props: options.assignments === "binding-and-properties" }];
    case "static-members-only":
      return typescriptEslintClassOptions(options);
    case "naming-convention":
      return typescriptEslintNamingOptions(options);
    case "non-null-assertions":
      return options.rejects.map((assertion) => ({
        selector: assertion === "asserted-value" ? "TSNonNullExpression" : "[definite=true]",
        message: nonNullAssertionMessage[assertion],
      }));
    case "skipped-tests":
      return options.coverage === "including-conditional-and-todo" ? ["conditional-and-todo"] : [];
  }
};

export const readEslintCheckOptions = (request: {
  readonly settings: EslintPieceSettings;
  readonly edition: Edition;
  readonly checkOptions: CheckOptionBinding["checkOptions"];
}): RuleOptions => {
  const { checkOptions } = request;
  return checkOptions.kind === "piece" ? ruleOptionsOf(request) : eslintArguments(checkOptions);
};
