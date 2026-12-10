import { describe, expect, it } from "vitest";

import { reusedTypescriptEslintRules } from "./reused-typescript-eslint-rules.ts";

describe("reusedTypescriptEslintRules", () => {
  it("holds typescript-eslint's rules by their ids, each with its create function", () => {
    const { rules } = reusedTypescriptEslintRules;

    const parameterCount = rules["max-params"];

    expect(parameterCount).toEqual(
      expect.objectContaining({ meta: expect.any(Object), create: expect.any(Function) }),
    );
  });
});
