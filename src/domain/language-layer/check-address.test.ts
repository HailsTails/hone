import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { createClauseAddress } from "../rule-set/create-clause-address.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { checkAddressOf, qualifiedCheckAddressOf } from "./check-address.ts";
import type { Check, Engine, Principle, Symptom } from "./symptom-catalogue.ts";

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const WALKER: Engine = { name: "walker" };

const LOOP_KEYWORD: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [
    {
      case: {
        ruleSet: TOOL_RULE_SET,
        name: "makes-a-new-value-from-what-it-has",
        title: "Makes a new value from what it has",
        standing: "accepted",
        owes: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
      },
      points: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
    },
  ],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

describe("checkAddressOf", () => {
  it("addresses a check that is its clause's only check by its symptom and its name", () => {
    const clause = createClauseAddress("CD-15#loops");
    assert(clause.outcome === "ok");
    const check = {
      ...LOOP_KEYWORD_LOOPS,
      clause: clause.value,
    };

    const checkAddress = checkAddressOf({ check });

    expect(checkAddress).toBe("loop-keyword#loops");
  });

  it("addresses one symptom's check on a clause that sees several by its symptom and its name", () => {
    const clause = createClauseAddress("CD-27#test-body-logic");
    assert(clause.outcome === "ok");
    const check = {
      ...REBINDING_TEST_BODY,
      clause: clause.value,
    };

    const checkAddress = checkAddressOf({ check });

    expect(checkAddress).toBe("rebinding#test-body");
  });
});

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
      symptom: { ...LOOP_KEYWORD, ruleSet: { name: acme.value } },
    };

    const qualified = qualifiedCheckAddressOf({ check });

    expect(qualified).toBe("acme/loop-keyword#loops");
  });
});
