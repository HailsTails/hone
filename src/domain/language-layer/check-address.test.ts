import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../rule-set/rule-set-facts.ts";
import { createClauseAddress } from "../rule-set/upgrade/create-clause-address.ts";
import { qualifiedCheckAddressOf } from "./check-address.ts";
import type { Check, Engine } from "./symptom-catalogue.ts";

const WALKER: Engine = { name: "walker" };

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

describe("qualifiedCheckAddressOf", () => {
  it("gives a check of Hone's own rule set by its symptom and name alone", () => {
    const clause = createClauseAddress("CD-15#loops");
    assert(clause.outcome === "ok");
    const check = {
      ...LOOP_KEYWORD_LOOPS,
      clause: clause.value,
    };

    const qualified = qualifiedCheckAddressOf({ check });

    expect(qualified).toBe("loop-keyword#loops");
  });

  it("puts the team's rule set before a check of a team's symptom", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const clause = createClauseAddress("CD-15#loops");
    assert(clause.outcome === "ok");
    const check = {
      ...LOOP_KEYWORD_LOOPS,
      clause: clause.value,
      symptom: { ...LOOP_KEYWORD_LOOPS.symptom, ruleSet: { name: acme.value } },
    };

    const qualified = qualifiedCheckAddressOf({ check });

    expect(qualified).toBe("acme/loop-keyword#loops");
  });
});
