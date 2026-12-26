import { describe, expect, it } from "vitest";

import { mapRuleToTypeNeed } from "./rule-type-need.ts";

describe("mapRuleToTypeNeed", () => {
  it.each([
    { rule: "typescript/no-floating-promises", typeNeed: "needs-types" },
    { rule: "typescript/no-explicit-any", typeNeed: "needs-no-types" },
    { rule: "eslint/max-params", typeNeed: "needs-no-types" },
  ])("gives $typeNeed for $rule", ({ rule, typeNeed }) => {
    const mapped = mapRuleToTypeNeed(rule);

    expect(mapped).toBe(typeNeed);
  });
});
