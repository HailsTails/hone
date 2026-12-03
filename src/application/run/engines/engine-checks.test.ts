import { describe, expect, it } from "vitest";

import type { Check, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { mapCataloguesToEngineChecks, mapChecksToEngineChecks } from "./engine-checks.ts";

const NO_CONTENT = { symptoms: [], checks: [], recipes: [], cases: [], namedBans: [] };

const LOOP_KEYWORD: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "seen",
  mayIndicate: [],
  breachUsuallySits: "somewhere",
  recipes: [],
  correctUses: [],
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

const CLASS: Check = {
  name: "class",
  symptom: { ruleSet: TOOL_RULE_SET, name: "class-keyword" },
  page: "class-keyword/class.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }],
};

describe("mapChecksToEngineChecks", () => {
  it("gives each check with the title of its symptom", () => {
    const checks: readonly Check[] = [
      {
        name: "for-of",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
        page: "loop-keyword/for-of.md",
        forms: [],
        findingSpecifics: [],
        engines: [{ name: "walker" }],
      },
    ];
    const content = { symptoms: new Map([["loop-keyword", { title: "Loop keyword" }]]) };

    const engineChecks = mapChecksToEngineChecks({ checks, content });

    expect(engineChecks).toEqual({
      outcome: "ok",
      value: [
        {
          name: "for-of",
          symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword", title: "Loop keyword" },
          engines: [{ name: "walker" }],
        },
      ],
    });
  });

  it("fails naming the symptom a check names and the content does not hold", () => {
    const checks: readonly Check[] = [
      {
        name: "for-of",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
        page: "loop-keyword/for-of.md",
        forms: [],
        findingSpecifics: [],
        engines: [{ name: "walker" }],
      },
    ];
    const content = { symptoms: new Map([["authored-class-or-this", { title: "Class" }]]) };

    const engineChecks = mapChecksToEngineChecks({ checks, content });

    expect(engineChecks).toEqual({
      outcome: "failed",
      error: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      },
    });
  });
});

describe("mapCataloguesToEngineChecks", () => {
  it("gives the checks of every catalogue with the title of the symptom each names across them", () => {
    const first = { ...NO_CONTENT, symptoms: [LOOP_KEYWORD], checks: [FOR_OF] };
    const second = { ...NO_CONTENT, symptoms: [CLASS_KEYWORD], checks: [CLASS] };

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
});
