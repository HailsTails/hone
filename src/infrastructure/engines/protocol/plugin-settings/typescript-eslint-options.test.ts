import { describe, expect, it } from "vitest";

import {
  mapNameEndingsToRuleOptions,
  typescriptEslintClassOptions,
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

describe("mapNameEndingsToRuleOptions", () => {
  it("rejects function and variable names ending in a declared word, sparing the listed names", () => {
    const options = mapNameEndingsToRuleOptions({
      kind: "name-endings",
      endings: [
        { word: "Of", notEndingIn: [] },
        { word: "Over", notEndingIn: ["CarriedOver", "Takeover"] },
      ],
    });

    expect(options).toEqual([
      { selector: "variable", modifiers: ["destructured"], format: null },
      {
        selector: "function",
        format: null,
        custom: { regex: "[a-z0-9](?:Of|(?<!Carried)Over)$", match: false },
      },
      {
        selector: "variable",
        format: null,
        custom: { regex: "[a-z0-9](?:Of|(?<!Carried)Over)$", match: false },
      },
    ]);
  });

  it("rejects no name when it was handed no endings", () => {
    const options = mapNameEndingsToRuleOptions({ kind: "name-endings", endings: [] });

    expect(options).toEqual([
      { selector: "variable", modifiers: ["destructured"], format: null },
      { selector: "function", format: null, custom: { regex: "(?!)", match: false } },
      { selector: "variable", format: null, custom: { regex: "(?!)", match: false } },
    ]);
  });
});
