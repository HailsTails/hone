import { describe, expect, it } from "vitest";

import { reusedTypescriptEslintRules } from "./infrastructure/engines/oxlint/runner/toolchain/reused-typescript-eslint-rules.ts";
import rules from "./reused-typescript-eslint-rules.ts";

describe("the reused typescript-eslint rules entry", () => {
  it("gives the typescript-eslint rules the ESLint toolchain reuses", () => {
    const given = rules;

    expect(given).toBe(reusedTypescriptEslintRules);
  });
});
