import { describe, expect, it } from "vitest";

import {
  ESLINT_REQUIREMENT,
  TYPESCRIPT_ESLINT_PARSER_REQUIREMENT,
  TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT,
} from "./eslint-peer-requirements.ts";

describe("ESLint peer requirements", () => {
  it("supports ESLint 9 from 9.39.5 and ESLint 10 from 10.15.0, as an optional peer", () => {
    const requirement = ESLINT_REQUIREMENT;

    expect(requirement).toEqual({
      packageName: "eslint",
      peer: "optional",
      lines: [
        { floor: "9.39.5", below: "10.0.0" },
        { floor: "10.15.0", below: "11.0.0" },
      ],
    });
  });

  it("supports typescript-eslint's parser 8 from 8.58.0, the first release whose peers accept ESLint 10 and TypeScript 6", () => {
    const requirement = TYPESCRIPT_ESLINT_PARSER_REQUIREMENT;

    expect(requirement).toEqual({
      packageName: "@typescript-eslint/parser",
      peer: "optional",
      lines: [{ floor: "8.58.0", below: "9.0.0" }],
    });
  });

  it("supports typescript-eslint's plugin 8 from 8.58.0, the same floor as its parser", () => {
    const requirement = TYPESCRIPT_ESLINT_PLUGIN_REQUIREMENT;

    expect(requirement).toEqual({
      packageName: "@typescript-eslint/eslint-plugin",
      peer: "optional",
      lines: [{ floor: "8.58.0", below: "9.0.0" }],
    });
  });
});
