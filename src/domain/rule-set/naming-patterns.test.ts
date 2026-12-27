import { describe, expect, it } from "vitest";

import { createNamingPatterns } from "./naming-patterns.ts";

describe("createNamingPatterns", () => {
  it.each([
    {
      kind: "constant",
      accepted: ["2d", "userName2", "UserName2", "API", "I2", "MAX_SIZE", "A_B_C"],
      refused: [
        "USER__NAME",
        "user_name",
        "user-name",
        "_",
        "__userName$$",
        "$$UserName__",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "variable",
      accepted: ["2d", "userName2", "UserName2", "I2", "_", "__userName$$", "$$UserName__"],
      refused: [
        "API",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "function",
      accepted: ["2d", "userName2", "UserName2", "I2", "_", "__userName$$", "$$UserName__"],
      refused: [
        "API",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "globalFunction",
      accepted: [
        "2d",
        "userName2",
        "UserName2",
        "API",
        "I2",
        "_",
        "__userName$$",
        "$$UserName__",
        "__API$$",
      ],
      refused: ["MAX_SIZE", "A_B_C", "USER__NAME", "user_name", "user-name", "__A_B$$"],
    },
    {
      kind: "parameter",
      accepted: ["2d", "userName2", "UserName2", "I2", "_", "__userName$$", "$$UserName__"],
      refused: [
        "API",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "type",
      accepted: ["UserName2", "I2", "_", "$$UserName__"],
      refused: [
        "2d",
        "userName2",
        "API",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "__userName$$",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "enumMember",
      accepted: ["API", "I2", "MAX_SIZE", "A_B_C"],
      refused: [
        "2d",
        "userName2",
        "UserName2",
        "USER__NAME",
        "user_name",
        "user-name",
        "_",
        "__userName$$",
        "$$UserName__",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "classMember",
      accepted: ["2d", "userName2", "_", "__userName$$"],
      refused: [
        "UserName2",
        "API",
        "I2",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "$$UserName__",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "staticMember",
      accepted: [
        "2d",
        "userName2",
        "API",
        "I2",
        "MAX_SIZE",
        "A_B_C",
        "_",
        "__userName$$",
        "__API$$",
        "__A_B$$",
      ],
      refused: ["UserName2", "USER__NAME", "user_name", "user-name", "$$UserName__"],
    },
    {
      kind: "objectProperty",
      accepted: ["2d", "userName2"],
      refused: [
        "UserName2",
        "API",
        "I2",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "_",
        "__userName$$",
        "$$UserName__",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "objectMethod",
      accepted: ["2d", "userName2", "_", "__userName$$"],
      refused: [
        "UserName2",
        "API",
        "I2",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "$$UserName__",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "typeProperty",
      accepted: ["2d", "userName2", "UserName2", "I2"],
      refused: [
        "API",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "_",
        "__userName$$",
        "$$UserName__",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "typeMethod",
      accepted: ["2d", "userName2", "_", "__userName$$"],
      refused: [
        "UserName2",
        "API",
        "I2",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "$$UserName__",
        "__API$$",
        "__A_B$$",
      ],
    },
    {
      kind: "defaultImport",
      accepted: [
        "2d",
        "userName2",
        "UserName2",
        "API",
        "I2",
        "MAX_SIZE",
        "A_B_C",
        "_",
        "__userName$$",
        "$$UserName__",
        "__API$$",
        "__A_B$$",
      ],
      refused: ["USER__NAME", "user_name", "user-name"],
    },
    {
      kind: "namespaceImport",
      accepted: ["2d", "userName2", "UserName2", "I2", "_", "__userName$$", "$$UserName__"],
      refused: [
        "API",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "__API$$",
        "__A_B$$",
      ],
    },
  ] as const)(
    "with nothing chosen, takes only its own default casings for a $kind",
    ({ kind, accepted, refused }) => {
      const patterns = createNamingPatterns({});

      const pattern = new RegExp(patterns[kind], "u");

      expect(accepted).not.toContainEqual(expect.not.stringMatching(pattern));
      expect(refused).not.toContainEqual(expect.stringMatching(pattern));
    },
  );

  it.each([
    {
      casing: "camelCase",
      accepted: ["2d", "userName2", "_", "__userName$$", "a"],
      refused: [
        "UserName2",
        "API",
        "I2",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "$$UserName__",
        "__API$$",
        "__A_B$$",
        "a_b_c",
        "user__name",
        "A",
        "A12",
        "Ab",
        "APIRoot",
      ],
    },
    {
      casing: "PascalCase",
      accepted: ["UserName2", "I2", "_", "$$UserName__", "A", "A12", "Ab", "APIRoot"],
      refused: [
        "2d",
        "userName2",
        "API",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user_name",
        "user-name",
        "__userName$$",
        "__API$$",
        "__A_B$$",
        "a_b_c",
        "user__name",
        "a",
      ],
    },
    {
      casing: "snake_case",
      accepted: ["2d", "user_name", "_", "a_b_c", "a"],
      refused: [
        "userName2",
        "UserName2",
        "API",
        "I2",
        "MAX_SIZE",
        "A_B_C",
        "USER__NAME",
        "user-name",
        "__userName$$",
        "$$UserName__",
        "__API$$",
        "__A_B$$",
        "user__name",
        "A",
        "A12",
        "Ab",
        "APIRoot",
      ],
    },
    {
      casing: "CONSTANT_CASE",
      accepted: ["API", "I2", "MAX_SIZE", "A_B_C", "_", "__API$$", "__A_B$$", "A", "A12"],
      refused: [
        "2d",
        "userName2",
        "UserName2",
        "USER__NAME",
        "user_name",
        "user-name",
        "__userName$$",
        "$$UserName__",
        "a_b_c",
        "user__name",
        "a",
        "Ab",
        "APIRoot",
      ],
    },
  ] as const)(
    "with $casing chosen for variables, takes only names in that casing",
    ({ casing, accepted, refused }) => {
      const patterns = createNamingPatterns({ variable: [casing] });

      const pattern = new RegExp(patterns.variable, "u");

      expect(accepted).not.toContainEqual(expect.not.stringMatching(pattern));
      expect(refused).not.toContainEqual(expect.stringMatching(pattern));
    },
  );

  it("takes a name in any casing chosen for its kind, with no edge marker where the kind refuses one", () => {
    const { constant } = createNamingPatterns({ constant: ["snake_case", "PascalCase"] });

    expect(constant).toBe(
      "^(?:[a-z0-9]+(?:_[a-z0-9]+)*|[A-Z](?:[A-Za-z0-9]*[a-z][A-Za-z0-9]*|[0-9]*))$",
    );
  });

  it.each([
    "constant",
    "variable",
    "function",
    "globalFunction",
    "parameter",
    "type",
    "enumMember",
    "classMember",
    "staticMember",
    "objectProperty",
    "objectMethod",
    "typeProperty",
    "typeMethod",
    "defaultImport",
    "namespaceImport",
  ] as const)("changes only the pattern of %s when that kind is the one chosen", (kind) => {
    const defaults = createNamingPatterns({});

    const chosen = createNamingPatterns({ [kind]: ["snake_case"] });

    const matched = new RegExp(chosen[kind], "u").test("user_name");

    expect(matched).toBe(true);
    expect(chosen).toEqual({ ...defaults, [kind]: chosen[kind] });
  });
});
