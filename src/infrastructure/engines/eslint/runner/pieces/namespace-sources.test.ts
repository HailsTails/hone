import { describe, expect, it } from "vitest";

import { findRepeatedRule, mapRulesToNamespaceSources } from "./namespace-sources.ts";

describe("findRepeatedRule", () => {
  it("finds the second selection of one rule id", () => {
    const rules = [
      { namespace: "hone", ruleId: "hone/no-class-authoring", source: "class.ts" },
      { namespace: "loops", ruleId: "loops/no-for-of", source: "loops.ts" },
      { namespace: "hone", ruleId: "hone/no-class-authoring", source: "other.ts" },
    ];

    const repeated = findRepeatedRule(rules);

    expect(repeated).toEqual({
      namespace: "hone",
      ruleId: "hone/no-class-authoring",
      source: "other.ts",
    });
  });

  it("finds none when every rule id is selected once, two of them in one namespace", () => {
    const rules = [
      { namespace: "hone", ruleId: "hone/no-class-authoring", source: "class.ts" },
      { namespace: "hone", ruleId: "hone/no-extraneous-class", source: "static.ts" },
    ];

    const repeated = findRepeatedRule(rules);

    expect(repeated).toBeUndefined();
  });
});

describe("mapRulesToNamespaceSources", () => {
  it("gives each namespace its distinct sources in the order the rules name them", () => {
    const rules = [
      { namespace: "hone", ruleId: "hone/no-class-authoring", source: "class.ts" },
      { namespace: "loops", ruleId: "loops/no-for-of", source: "loops.ts" },
      { namespace: "hone", ruleId: "hone/no-extraneous-class", source: "static.ts" },
      { namespace: "hone", ruleId: "hone/no-this", source: "class.ts" },
    ];

    const namespaces = mapRulesToNamespaceSources({
      rules,
      mapSourceToKey: (source) => source,
    });

    expect(namespaces).toEqual([
      { namespace: "hone", sources: ["class.ts", "static.ts"] },
      { namespace: "loops", sources: ["loops.ts"] },
    ]);
  });
});
