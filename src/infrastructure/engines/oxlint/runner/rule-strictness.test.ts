import { describe, expect, it } from "vitest";

import { mapRuleToStrictness } from "./rule-strictness.ts";

describe("mapRuleToStrictness", () => {
  it("names both options for the rule that judges conditions by their type", () => {
    const options = mapRuleToStrictness("typescript/no-unnecessary-condition");

    expect(options).toEqual(["strictNullChecks", "noUncheckedIndexedAccess"]);
  });

  it("names no option for a rule whose findings hold without them", () => {
    const options = mapRuleToStrictness("typescript/no-floating-promises");

    expect(options).toEqual([]);
  });
});
