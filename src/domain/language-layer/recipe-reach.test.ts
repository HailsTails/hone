import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { findRecipeFaults, type Indicated, mapServesToIndicated } from "./recipe-reach.ts";
import type { Pointed, Principle, Rule } from "./symptom-catalogue.ts";

const TESTS_ARE_OURS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "tests-are-ours",
  title: "Tests are ours",
};

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const WRITTEN_OUT_ANSWERS: Pointed = {
  kind: "rule",
  rule: {
    ruleSet: TOOL_RULE_SET,
    name: "written-out-answers",
    title: "Written-out answers",
    principle: TESTS_ARE_OURS,
    standing: "accepted",
  },
};

const STRAIGHT_THROUGH: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "straight-through-tests",
  title: "Straight-through tests",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const STRAIGHT_THROUGH_TESTS: Pointed = { kind: "rule", rule: STRAIGHT_THROUGH };

type IndicatedRow = {
  readonly name: string;
  readonly point: Pointed;
  readonly serves: readonly Pointed[];
  readonly expected: Indicated;
};

describe("mapServesToIndicated", () => {
  it.each<IndicatedRow>([
    {
      name: "the rule the symptom indicates",
      point: WRITTEN_OUT_ANSWERS,
      serves: [WRITTEN_OUT_ANSWERS],
      expected: "indicated",
    },
    {
      name: "a rule of the principle the symptom indicates",
      point: { kind: "principle", principle: TESTS_ARE_OURS },
      serves: [WRITTEN_OUT_ANSWERS],
      expected: "indicated",
    },
    {
      name: "the principle the symptom indicates",
      point: { kind: "principle", principle: TESTS_ARE_OURS },
      serves: [{ kind: "principle", principle: TESTS_ARE_OURS }],
      expected: "indicated",
    },
    {
      name: "second the rule the symptom indicates",
      point: WRITTEN_OUT_ANSWERS,
      serves: [STRAIGHT_THROUGH_TESTS, WRITTEN_OUT_ANSWERS],
      expected: "indicated",
    },
    {
      name: "another rule of the same principle",
      point: STRAIGHT_THROUGH_TESTS,
      serves: [WRITTEN_OUT_ANSWERS],
      expected: "not-indicated",
    },
    {
      name: "the principle of a rule the symptom indicates",
      point: WRITTEN_OUT_ANSWERS,
      serves: [{ kind: "principle", principle: TESTS_ARE_OURS }],
      expected: "not-indicated",
    },
    {
      name: "another principle",
      point: { kind: "principle", principle: NO_HIDDEN_EFFECTS },
      serves: [WRITTEN_OUT_ANSWERS],
      expected: "not-indicated",
    },
  ])("gives $expected for a recipe serving $name", ({ point, serves, expected }) => {
    const indicated = mapServesToIndicated({ points: [point], serves });

    expect(indicated).toBe(expected);
  });
});

describe("findRecipeFaults", () => {
  it("faults each recipe that serves nothing the symptom indicates", () => {
    const faults = findRecipeFaults({
      symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
      points: [WRITTEN_OUT_ANSWERS],
      recipes: [
        { name: "stub-with-vi-fn", serves: [STRAIGHT_THROUGH_TESTS, WRITTEN_OUT_ANSWERS] },
        { name: "assert-to-narrow", serves: [STRAIGHT_THROUGH_TESTS] },
      ],
    });

    expect(faults).toEqual([
      {
        kind: "recipe-not-indicated",
        symptom: "rebinding",
        recipe: "assert-to-narrow",
        serves: ["straight-through-tests"],
      },
    ]);
  });
});
