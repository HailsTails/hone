import { describe, expect, it } from "vitest";

import { ESLINT_TOOLCHAIN_REQUIREMENTS } from "./eslint-peer-requirements.ts";

describe("ESLint peer requirements", () => {
  it("declares the packages needed to load the shared rules as optional peers", () => {
    expect(ESLINT_TOOLCHAIN_REQUIREMENTS).toMatchObject([
      { packageName: "eslint", peer: "optional" },
      { packageName: "@typescript-eslint/parser", peer: "optional" },
      { packageName: "@typescript-eslint/eslint-plugin", peer: "optional" },
    ]);
  });

  it("supports typescript-eslint 8 from 8.58.0, the first release whose peers accept ESLint 10 and TypeScript 6", () => {
    expect(ESLINT_TOOLCHAIN_REQUIREMENTS).toMatchObject([
      { packageName: "eslint" },
      {
        packageName: "@typescript-eslint/parser",
        lines: [{ floor: "8.58.0", below: "9.0.0" }],
      },
      {
        packageName: "@typescript-eslint/eslint-plugin",
        lines: [{ floor: "8.58.0", below: "9.0.0" }],
      },
    ]);
  });
});
