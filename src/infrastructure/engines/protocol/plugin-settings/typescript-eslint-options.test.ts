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

describe("typescriptEslintNamingOptions", () => {
  it("names the same class member selectors for the override exception and the class member pattern", () => {
    const classMemberSelectors = ["classProperty", "classMethod", "accessor", "parameterProperty"];

    const options = typescriptEslintNamingOptions({
      kind: "naming-convention",
      exceptions: ["overrides"],
      patterns: {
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
      },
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
