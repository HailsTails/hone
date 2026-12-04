import { describe, expect, it } from "vitest";

import { eslint9ToolchainModules } from "./eslint-9-engine.ts";

describe("eslint9ToolchainModules", () => {
  it("gives ESLint 9's own core rules for a piece to reuse", async () => {
    const reused = await eslint9ToolchainModules.eslintRules();

    const rule = reused.rules["no-param-reassign"];

    expect(rule).toEqual(
      expect.objectContaining({ meta: expect.any(Object), create: expect.any(Function) }),
    );
  });
});
