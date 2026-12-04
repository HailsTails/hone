import { describe, expect, it } from "vitest";

import { createReusedRulePort } from "./reused-rules.ts";

const createsNoVisitor = () => ({});

describe("createReusedRulePort", () => {
  it("reads a core rule from ESLint's rules and a typescript-eslint rule from its plugin's", () => {
    const coreRule = { meta: { type: "suggestion" }, create: createsNoVisitor };
    const typescriptRule = { meta: { type: "problem" }, create: createsNoVisitor };
    const port = createReusedRulePort({
      eslint: new Map([["no-param-reassign", coreRule]]),
      "typescript-eslint": new Map([["max-params", typescriptRule]]),
    });

    const core = port.read({ reuses: "eslint", rule: "no-param-reassign" });
    const typescript = port.read({ reuses: "typescript-eslint", rule: "max-params" });

    expect([core, typescript]).toEqual([
      { outcome: "ok", value: { meta: { type: "suggestion" }, create: expect.any(Function) } },
      { outcome: "ok", value: { meta: { type: "problem" }, create: expect.any(Function) } },
    ]);
  });

  it("fails naming a rule the package does not hold, though another package holds it", () => {
    const port = createReusedRulePort({
      eslint: new Map(),
      "typescript-eslint": new Map([
        ["max-params", { meta: { type: "problem" }, create: createsNoVisitor }],
      ]),
    });

    const read = port.read({ reuses: "eslint", rule: "max-params" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "rule-missing", reuses: "eslint", rule: "max-params" },
    });
  });

  it("fails for a value under the rule's name that is not a rule", () => {
    const port = createReusedRulePort({
      eslint: new Map([["no-param-reassign", { create: "not a function" }]]),
      "typescript-eslint": new Map(),
    });

    const read = port.read({ reuses: "eslint", rule: "no-param-reassign" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "rule-missing", reuses: "eslint", rule: "no-param-reassign" },
    });
  });
});
