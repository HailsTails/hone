import { describe, expect, it } from "vitest";

import {
  typescriptEslintClassOptions,
  typescriptEslintNamingOptions,
} from "./typescript-eslint-options.ts";

describe("typescriptEslintClassOptions", () => {
  it("gives the TypeScript-ESLint vendor rule only the allowed class kinds", () => {
    const options = typescriptEslintClassOptions({
      kind: "static-members-only",
      allowedClassKinds: ["has-decorator"],
    });

    expect(options).toEqual([
      {
        allowConstructorOnly: false,
        allowEmpty: false,
        allowStaticOnly: false,
        allowWithDecorator: true,
      },
    ]);
  });
});

const PATTERNS = {
  constant: "^constant$",
  variable: "^variable$",
  function: "^function$",
  globalFunction: "^globalFunction$",
  parameter: "^parameter$",
  type: "^type$",
  enumMember: "^enumMember$",
  classMember: "^classMember$",
  staticMember: "^staticMember$",
  objectProperty: "^objectProperty$",
  objectMethod: "^objectMethod$",
  typeProperty: "^typeProperty$",
  typeMethod: "^typeMethod$",
  defaultImport: "^defaultImport$",
  namespaceImport: "^namespaceImport$",
};

describe("typescriptEslintNamingOptions", () => {
  it("writes each pattern for its own selector and modifiers, in the order typescript-eslint reads them", () => {
    const options = typescriptEslintNamingOptions({
      kind: "naming-convention",
      exceptions: [],
      patterns: PATTERNS,
    });

    expect(options).toStrictEqual([
      {
        selector: "variable",
        modifiers: ["const"],
        format: null,
        custom: { regex: "^constant$", match: true },
      },
      { selector: "variable", format: null, custom: { regex: "^variable$", match: true } },
      { selector: "function", format: null, custom: { regex: "^function$", match: true } },
      {
        selector: "function",
        modifiers: ["global"],
        format: null,
        custom: { regex: "^globalFunction$", match: true },
      },
      { selector: "parameter", format: null, custom: { regex: "^parameter$", match: true } },
      { selector: "typeLike", format: null, custom: { regex: "^type$", match: true } },
      { selector: "enumMember", format: null, custom: { regex: "^enumMember$", match: true } },
      {
        selector: ["classProperty", "classMethod", "accessor", "parameterProperty"],
        format: null,
        custom: { regex: "^classMember$", match: true },
      },
      {
        selector: ["classProperty", "accessor"],
        modifiers: ["static"],
        format: null,
        custom: { regex: "^staticMember$", match: true },
      },
      {
        selector: "objectLiteralProperty",
        format: null,
        custom: { regex: "^objectProperty$", match: true },
      },
      {
        selector: "objectLiteralMethod",
        format: null,
        custom: { regex: "^objectMethod$", match: true },
      },
      { selector: "typeProperty", format: null, custom: { regex: "^typeProperty$", match: true } },
      { selector: "typeMethod", format: null, custom: { regex: "^typeMethod$", match: true } },
      {
        selector: "import",
        modifiers: ["default"],
        format: null,
        custom: { regex: "^defaultImport$", match: true },
      },
      {
        selector: "import",
        modifiers: ["namespace"],
        format: null,
        custom: { regex: "^namespaceImport$", match: true },
      },
    ]);
  });

  it("names the same class member selectors for the override exception and the class member pattern", () => {
    const classMemberSelectors = ["classProperty", "classMethod", "accessor", "parameterProperty"];

    const options = typescriptEslintNamingOptions({
      kind: "naming-convention",
      exceptions: ["overrides"],
      patterns: PATTERNS,
    });
    const overrideException = options[0];
    const classMemberPattern = options[8];

    expect(overrideException).toEqual({
      selector: classMemberSelectors,
      modifiers: ["override"],
      format: null,
    });
    expect(classMemberPattern).toEqual({
      selector: classMemberSelectors,
      format: null,
      custom: { regex: "^classMember$", match: true },
    });
  });
});
