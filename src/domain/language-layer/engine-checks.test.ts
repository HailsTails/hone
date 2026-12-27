import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/rule-set-facts.ts";
import { mapCatalogueToEngineChecks } from "./engine-checks.ts";
import type { Check } from "./symptom-catalogue.ts";

describe("mapCatalogueToEngineChecks", () => {
  it("lists the address of every check one engine runs, in code-unit order, leaving out the rest", () => {
    const checks: readonly Check[] = [
      {
        name: "loops",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
        page: "loop-keyword/loops.md",
        engines: [{ name: "walker" }, { name: "eslint" }],
        forms: [],
        findingSpecifics: [],
      },
      {
        name: "skipped-tests",
        symptom: { ruleSet: TOOL_RULE_SET, name: "test-switched-off" },
        page: "test-switched-off/skipped-tests.md",
        engines: [{ name: "eslint" }],
        forms: [],
        findingSpecifics: [],
      },
      {
        name: "class-keyword",
        symptom: { ruleSet: TOOL_RULE_SET, name: "authored-class-or-this" },
        page: "authored-class-or-this/class-keyword.md",
        engines: [{ name: "walker" }],
        forms: [],
        findingSpecifics: [],
      },
    ];

    const walkerChecks = mapCatalogueToEngineChecks({ checks, engine: "walker" });

    expect(walkerChecks).toEqual(["authored-class-or-this#class-keyword", "loop-keyword#loops"]);
  });
});
