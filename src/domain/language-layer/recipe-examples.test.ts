import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../rule-set/rule-set-facts.ts";
import { findExampleFaults, listUndeclaredForms } from "./recipe-examples.ts";
import { createRuleContent } from "./rule-content.ts";
import type {
  Case,
  CheckContent,
  Principle,
  RecipeExample,
  Rule,
  Symptom,
} from "./symptom-catalogue.ts";

const TESTS_ARE_OURS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "tests-are-ours",
  title: "Tests are ours",
};

const WRITTEN_OUT_ANSWERS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "written-out-answers",
  title: "Written-out answers",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const STRAIGHT_THROUGH_TESTS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "straight-through-tests",
  title: "Straight-through tests",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const KEEPS_STATE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "keeps-state",
  title: "Keeps state",
  standing: "accepted",
  owes: [],
};

const REBINDING: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "rebinding",
  title: "Rebinding",
  seen: "A let.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const TEST_BODY: CheckContent = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  page: "rebinding/test-body.md",
  forms: [
    {
      name: "a-let",
      fix: "A reassigned local makes the test depend on hidden state. Keep the expected values fixed and assert the interaction you need to observe.",
    },
  ],
  findingSpecifics: [],
};

const STUB = { ruleSet: TOOL_RULE_SET, name: "stub-with-vi-fn" };

const RECORDED_LET: RecipeExample = {
  name: "a-recorded-let",
  page: "stub-with-vi-fn/a-recorded-let.md",
  answers: [
    {
      check: { name: "test-body", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
      form: "a-let",
    },
  ],
};

describe("findExampleFaults", () => {
  it("finds no fault where a rule the recipe serves is one the symptom indicates", () => {
    const found = findExampleFaults({
      recipe: STUB,
      examples: [RECORDED_LET],
      serves: [
        { kind: "rule", rule: STRAIGHT_THROUGH_TESTS },
        { kind: "rule", rule: WRITTEN_OUT_ANSWERS },
      ],
      content: createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: {
              symptoms: [
                {
                  ...REBINDING,
                  mayIndicate: [
                    { case: KEEPS_STATE, points: [{ kind: "rule", rule: WRITTEN_OUT_ANSWERS }] },
                  ],
                },
              ],
              checks: [TEST_BODY],
              recipes: [],
              cases: [],
              namedBans: [],
              principles: [],
              rules: [],
              recordKinds: [],
              reviewOnlyChecks: [],
            },
          },
        ],
      }),
    });

    expect(found).toEqual([]);
  });

  it("faults an example whose recipe serves nothing the symptom indicates, naming each thing it serves", () => {
    const found = findExampleFaults({
      recipe: STUB,
      examples: [RECORDED_LET],
      serves: [
        { kind: "rule", rule: STRAIGHT_THROUGH_TESTS },
        {
          kind: "principle",
          principle: {
            ruleSet: TOOL_RULE_SET,
            name: "no-hidden-effects",
            title: "No hidden effects",
          },
        },
      ],
      content: createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: {
              symptoms: [
                {
                  ...REBINDING,
                  mayIndicate: [
                    { case: KEEPS_STATE, points: [{ kind: "rule", rule: WRITTEN_OUT_ANSWERS }] },
                  ],
                },
              ],
              checks: [TEST_BODY],
              recipes: [],
              cases: [],
              namedBans: [],
              principles: [],
              rules: [],
              recordKinds: [],
              reviewOnlyChecks: [],
            },
          },
        ],
      }),
    });

    expect(found).toEqual([
      {
        kind: "example-not-indicated",
        recipe: "stub-with-vi-fn",
        example: "a-recorded-let",
        check: "rebinding#test-body",
        symptom: "rebinding",
        serves: ["straight-through-tests", "no-hidden-effects"],
      },
    ]);
  });

  it("faults an example when only another rule set owns the check name", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const found = findExampleFaults({
      recipe: STUB,
      examples: [RECORDED_LET],
      serves: [{ kind: "rule", rule: WRITTEN_OUT_ANSWERS }],
      content: createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: {
              symptoms: [REBINDING],
              checks: [
                {
                  ...TEST_BODY,
                  symptom: { ...TEST_BODY.symptom, ruleSet: { name: acme.value } },
                },
              ],
              recipes: [],
              cases: [],
              namedBans: [],
              principles: [],
              rules: [],
              recordKinds: [],
              reviewOnlyChecks: [],
            },
          },
        ],
      }),
    });

    expect(found).toEqual([
      {
        kind: "check-unheld",
        recipe: "stub-with-vi-fn",
        example: "a-recorded-let",
        check: "rebinding#test-body",
      },
    ]);
  });

  it("faults an example whose check's symptom no catalogue holds", () => {
    const found = findExampleFaults({
      recipe: STUB,
      examples: [RECORDED_LET],
      serves: [{ kind: "rule", rule: WRITTEN_OUT_ANSWERS }],
      content: createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: {
              symptoms: [],
              checks: [TEST_BODY],
              recipes: [],
              cases: [],
              namedBans: [],
              principles: [],
              rules: [],
              recordKinds: [],
              reviewOnlyChecks: [],
            },
          },
        ],
      }),
    });

    expect(found).toEqual([
      {
        kind: "check-unheld",
        recipe: "stub-with-vi-fn",
        example: "a-recorded-let",
        check: "rebinding#test-body",
      },
    ]);
  });

  it("finds no fault in a recipe with no examples", () => {
    const found = findExampleFaults({
      recipe: STUB,
      examples: [],
      serves: [{ kind: "rule", rule: WRITTEN_OUT_ANSWERS }],
      content: createRuleContent({ catalogues: [] }),
    });

    expect(found).toEqual([]);
  });
});

describe("listUndeclaredForms", () => {
  it("lists each answer whose check does not declare its form, and none for a check the rule sets lack", () => {
    const rebinding = { ruleSet: TOOL_RULE_SET, name: "rebinding" };
    const [declared] = RECORDED_LET.answers;
    assert.isDefined(declared);
    const undeclared = { check: { name: "test-body", symptom: rebinding }, form: "a-var" };
    const unheld = { check: { name: "retired", symptom: rebinding }, form: "a-let" };

    const listed = listUndeclaredForms({
      content: createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: {
              symptoms: [REBINDING],
              checks: [TEST_BODY],
              recipes: [
                {
                  ...STUB,
                  title: "Stub with vi.fn",
                  standing: "accepted",
                  reason: { text: "it records its calls", standing: "accepted" },
                  examples: [{ ...RECORDED_LET, answers: [declared, undeclared, unheld] }],
                },
              ],
              cases: [],
              namedBans: [],
              principles: [],
              rules: [],
              recordKinds: [],
              reviewOnlyChecks: [],
            },
          },
        ],
      }),
    });

    expect(listed).toEqual([{ recipe: STUB, example: "a-recorded-let", answered: undeclared }]);
  });
});
