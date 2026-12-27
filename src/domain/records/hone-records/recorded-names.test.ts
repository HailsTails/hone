import { assert, describe, expect, it, vi } from "vitest";

import type { RuleContent } from "../../language-layer/rule-content.ts";
import { TOOL_RULE_SET } from "../../rule-set/rule-set-facts.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import { createDebtReach, createDeviationRecipe, createFiledSymptom } from "./recorded-names.ts";

describe("createFiledSymptom", () => {
  it("files a record under a symptom the catalogue holds, with how the symptom authorises", () => {
    const symptom = vi
      .fn<RuleContent<"correctUses">["symptom"]>()
      .mockReturnValue({ outcome: "ok", value: { correctUses: [] } });

    const filed = createFiledSymptom({
      content: { symptom },
      ruleSet: TOOL_RULE_SET,
      name: "claimed-type",
    });

    expect({ filed, asked: symptom.mock.calls }).toEqual({
      filed: {
        outcome: "ok",
        value: {
          symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
          authorisation: { authorised: "no-correct-use" },
        },
      },
      asked: [[{ ruleSet: TOOL_RULE_SET, name: "claimed-type" }]],
    });
  });

  it("refuses a record whose symptom the catalogue does not hold", () => {
    const symptom = vi.fn<RuleContent<"correctUses">["symptom"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "symptom-unheld", symptom: { ruleSet: TOOL_RULE_SET, name: "unheard-of" } },
    });

    const filed = createFiledSymptom({
      content: { symptom },
      ruleSet: TOOL_RULE_SET,
      name: "unheard-of",
    });

    expect(filed).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-symptom", symptom: "unheard-of" }],
    });
  });
});

describe("createDebtReach", () => {
  it.each([
    { reach: { reaches: "whole-symptom" } },
    {
      reach: {
        reaches: "one-check",
        check: {
          name: "cast-expressions",
          symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        },
      },
    },
  ] as const)("gives debt the $reach.reaches reach it records", ({ reach }) => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

    const debtReach = createDebtReach({ symptom, reach });

    expect(debtReach).toEqual({ outcome: "ok", value: reach });
  });

  it("refuses debt that names a check its symptom does not hold", () => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

    const debtReach = createDebtReach({
      symptom,
      reach: { reaches: "unknown-check", check: "angle-brackets" },
    });

    expect(debtReach).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-check", symptom: "claimed-type", check: "angle-brackets" }],
    });
  });
});

describe("createDeviationRecipe", () => {
  it.each([
    {
      recipeReason: "A stub states its answer.",
      recipe: {
        outcome: "ok",
        value: { ruleSet: TOOL_RULE_SET, name: "stub-with-vi-fn" },
      },
    },
    {
      recipeReason: "Stubs are simpler.",
      recipe: {
        outcome: "failed",
        error: [
          {
            kind: "recipe-reason-not-the-catalogues",
            recipe: { ruleSet: TOOL_RULE_SET, name: "stub-with-vi-fn" },
            recipeReason: "Stubs are simpler.",
            catalogueReason: "A stub states its answer.",
          },
        ],
      },
    },
  ])("holds a deviation to the catalogue's reason: $recipeReason", ({ recipeReason, recipe }) => {
    const found = vi.fn<RuleContent["recipe"]>().mockReturnValue({
      outcome: "ok",
      value: {
        ruleSet: TOOL_RULE_SET,
        name: "stub-with-vi-fn",
        title: "Stub with vi.fn",
        standing: "accepted",
        reason: { text: "A stub states its answer.", standing: "accepted" },
      },
    });

    const deviation = createDeviationRecipe({
      content: { recipe: found },
      ruleSet: TOOL_RULE_SET,
      name: "stub-with-vi-fn",
      recipeReason,
    });

    expect(deviation).toEqual(recipe);
  });

  it("refuses a deviation from a recipe the catalogue does not hold, by its full name", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const recipe = vi.fn<RuleContent["recipe"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "recipe-unheld", recipe: { ruleSet: { name: acme.value }, name: "stub" } },
    });

    const deviation = createDeviationRecipe({
      content: { recipe },
      ruleSet: { name: acme.value },
      name: "stub",
      recipeReason: "A stub states its answer.",
    });

    expect(deviation).toEqual({
      outcome: "failed",
      error: [{ kind: "unknown-recipe", recipe: "acme/stub" }],
    });
  });
});
