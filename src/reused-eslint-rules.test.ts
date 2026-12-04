import { describe, expect, it } from "vitest";

import { reusedEslintRules } from "./infrastructure/engines/eslint/runner/toolchain/reused-eslint-rules.ts";
import rules from "./reused-eslint-rules.ts";

describe("the reused ESLint rules entry", () => {
  it("gives the core rules the ESLint toolchain reuses", () => {
    const given = rules;

    expect(given).toBe(reusedEslintRules);
  });
});
