import { describe, expect, it } from "vitest";

import type { HeldCheck } from "../../../domain/language-layer/rule-content.ts";
import type { Check, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { mapCataloguesToEngineChecks, mapHeldChecksToEngineChecks } from "./engine-checks.ts";

const NO_CONTENT = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const CLASS_KEYWORD: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "class-keyword",
  title: "Class keyword",
  seen: "seen",
  mayIndicate: [],
  breachUsuallySits: "somewhere",
  recipes: [],
  correctUses: [],
};

const FOR_OF: Check = {
  name: "for-of",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/for-of.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }],
};

describe("mapHeldChecksToEngineChecks", () => {
  it("gives each held check with the title of its held symptom", () => {
    const checks: readonly HeldCheck<"title">[] = [
      {
        name: "for-of",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
        page: "loop-keyword/for-of.md",
        forms: [],
        findingSpecifics: [],
        engines: [{ name: "walker" }],
        heldSymptom: { title: "Loop keyword" },
      },
    ];

    const engineChecks = mapHeldChecksToEngineChecks({ checks });

    expect(engineChecks).toEqual([
      {
        name: "for-of",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword", title: "Loop keyword" },
        engines: [{ name: "walker" }],
      },
    ]);
  });
});

describe("mapCataloguesToEngineChecks", () => {
  it("gives the checks of every catalogue with the title of the symptom each names across them", () => {
    const loopKeyword: Symptom = {
      ruleSet: TOOL_RULE_SET,
      name: "loop-keyword",
      title: "Loop keyword",
      seen: "seen",
      mayIndicate: [],
      breachUsuallySits: "somewhere",
      recipes: [],
      correctUses: [],
    };
    const classCheck: Check = {
      name: "class",
      symptom: { ruleSet: TOOL_RULE_SET, name: "class-keyword" },
      page: "class-keyword/class.md",
      forms: [],
      findingSpecifics: [],
      engines: [{ name: "walker" }],
    };
    const first = { ...NO_CONTENT, symptoms: [loopKeyword], checks: [FOR_OF] };
    const second = { ...NO_CONTENT, symptoms: [CLASS_KEYWORD], checks: [classCheck] };

    const engineChecks = mapCataloguesToEngineChecks({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: first },
        { ruleSet: TOOL_RULE_SET, catalogue: second },
      ],
    });

    expect(engineChecks).toEqual({
      outcome: "ok",
      value: [
        {
          name: "for-of",
          symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword", title: "Loop keyword" },
          engines: [{ name: "walker" }],
        },
        {
          name: "class",
          symptom: { ruleSet: TOOL_RULE_SET, name: "class-keyword", title: "Class keyword" },
          engines: [{ name: "walker" }],
        },
      ],
    });
  });

  it("fails naming the symptom a check names and no catalogue holds", () => {
    const catalogue = { ...NO_CONTENT, symptoms: [CLASS_KEYWORD], checks: [FOR_OF] };

    const engineChecks = mapCataloguesToEngineChecks({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }],
    });

    expect(engineChecks).toEqual({
      outcome: "failed",
      error: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      },
    });
  });
});
