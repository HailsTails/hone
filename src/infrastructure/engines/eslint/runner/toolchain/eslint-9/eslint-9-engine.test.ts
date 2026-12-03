import { builtinRules } from "eslint-9/use-at-your-own-risk";
import { describe, expect, it } from "vitest";

import { eslint9ToolchainModules } from "./eslint-9-engine.ts";

describe("eslint9ToolchainModules", () => {
  it("gives ESLint 9's own core rules for a piece to reuse", async () => {
    const rules = await eslint9ToolchainModules.eslintRules();

    expect(rules).toEqual({ builtinRules });
  });
});
