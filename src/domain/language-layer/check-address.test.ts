import { describe, expect, it } from "vitest";

import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { clauseIdOf } from "../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../rule-set/rule-set-name-of.ts";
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

const LOOPS_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const TEST_BODY_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-27"),
  clause: clauseIdOf("test-body-logic"),
};

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  clause: LOOPS_CLAUSE,
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
};

const REBINDING_TEST_BODY: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  page: "rebinding/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
};

type AddressRow = { readonly name: string; readonly check: Check; readonly address: string };

describe("checkAddressOf", () => {
  it.each<AddressRow>([
    {
      name: "a check that is its clause's only check",
      check: LOOP_KEYWORD_LOOPS,
      address: "loop-keyword#loops",
    },
    {
      name: "one symptom's check on a clause that sees several",
      check: REBINDING_TEST_BODY,
      address: "rebinding#test-body",
    },
  ])("addresses $name by its symptom and its name", ({ check, address }) => {
    const checkAddress = checkAddressOf({ check });

    expect(checkAddress).toBe(address);
  });
});

describe("qualifiedCheckAddressOf", () => {
  it("gives a check of Hone's own rule set by its symptom and name alone", () => {
    const qualified = qualifiedCheckAddressOf({ check: LOOP_KEYWORD_LOOPS });

    expect(qualified).toBe("loop-keyword#loops");
  });

  it("puts the team's rule set before a check of a team's symptom", () => {
    const check = {
      ...LOOP_KEYWORD_LOOPS,
      symptom: { ...LOOP_KEYWORD, ruleSet: { name: ruleSetNameOf("acme") } },
    };

    const qualified = qualifiedCheckAddressOf({ check });

    expect(qualified).toBe("acme/loop-keyword#loops");
  });
});
