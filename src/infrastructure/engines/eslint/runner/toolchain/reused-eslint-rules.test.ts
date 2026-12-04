import { describe, expect, it } from "vitest";

import { reusedEslintRules } from "./reused-eslint-rules.ts";

describe("reusedEslintRules", () => {
  it("holds ESLint's core rules by their ids, each with its create function", () => {
    const { rules } = reusedEslintRules;

    const reassignment = rules["no-param-reassign"];

    expect(reassignment).toEqual(
      expect.objectContaining({ meta: expect.any(Object), create: expect.any(Function) }),
    );
  });
});
