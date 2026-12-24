import type {
  NamingOptions,
  StaticMembersOptions,
} from "../../../../domain/rule-set/check-options.ts";
import type { JsonValue } from "../../../../domain/settings/json-values/json-value.ts";

const CLASS_MEMBER_SELECTORS: readonly string[] = [
  "classProperty",
  "classMethod",
  "accessor",
  "parameterProperty",
];

const namingExceptions: Readonly<Record<NamingOptions["exceptions"][number], JsonValue>> = {
  "quoted-members": {
    selector: [
      "objectLiteralProperty",
      "objectLiteralMethod",
      "typeProperty",
      "typeMethod",
      "classProperty",
      "classMethod",
      "accessor",
      "enumMember",
    ],
    modifiers: ["requiresQuotes"],
    format: null,
  },
  "underscore-prefixed-unused": {
    selector: ["variable", "function", "parameter"],
    modifiers: ["unused"],
    format: null,
    filter: { regex: "^_", match: true },
  },
  destructuring: { selector: ["variable", "parameter"], modifiers: ["destructured"], format: null },
  imports: { selector: "import", format: null },
  overrides: {
    selector: [...CLASS_MEMBER_SELECTORS],
    modifiers: ["override"],
    format: null,
  },
};

export type NamingPatternSelector = {
  readonly pattern: keyof NamingOptions["patterns"];
  readonly selector: string | readonly string[];
  readonly modifiers?: readonly string[];
};

export const NAMING_PATTERN_SELECTORS: readonly NamingPatternSelector[] = [
  { pattern: "constant", selector: "variable", modifiers: ["const"] },
  { pattern: "variable", selector: "variable" },
  { pattern: "function", selector: "function" },
  { pattern: "globalFunction", selector: "function", modifiers: ["global"] },
  { pattern: "parameter", selector: "parameter" },
  { pattern: "type", selector: "typeLike" },
  { pattern: "enumMember", selector: "enumMember" },
  { pattern: "classMember", selector: CLASS_MEMBER_SELECTORS },
  { pattern: "staticMember", selector: ["classProperty", "accessor"], modifiers: ["static"] },
  { pattern: "objectProperty", selector: "objectLiteralProperty" },
  { pattern: "objectMethod", selector: "objectLiteralMethod" },
  { pattern: "typeProperty", selector: "typeProperty" },
  { pattern: "typeMethod", selector: "typeMethod" },
  { pattern: "defaultImport", selector: "import", modifiers: ["default"] },
  { pattern: "namespaceImport", selector: "import", modifiers: ["namespace"] },
];

const createNamingPattern = (request: {
  readonly selector: NamingPatternSelector;
  readonly regex: string;
}): JsonValue => {
  const { selector, modifiers } = request.selector;
  return {
    selector: typeof selector === "string" ? selector : [...selector],
    ...(modifiers === undefined ? {} : { modifiers: [...modifiers] }),
    format: null,
    custom: { regex: request.regex, match: true },
  };
};

export const typescriptEslintNamingOptions = (options: NamingOptions): readonly JsonValue[] => [
  ...options.exceptions.map((exception) => namingExceptions[exception]),
  ...NAMING_PATTERN_SELECTORS.map((selector) =>
    createNamingPattern({ selector, regex: options.patterns[selector.pattern] }),
  ),
];

export const typescriptEslintClassOptions = (
  options: StaticMembersOptions,
): readonly JsonValue[] => [
  {
    allowConstructorOnly: options.allowedClassKinds.includes("constructor-only"),
    allowEmpty: options.allowedClassKinds.includes("empty"),
    allowStaticOnly: false,
    allowWithDecorator: options.allowedClassKinds.includes("has-decorator"),
  },
];
