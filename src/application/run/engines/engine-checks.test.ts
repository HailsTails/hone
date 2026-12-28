import { describe, expect, it, vi } from "vitest";

import type { HeldCheck, RuleContent } from "../../../domain/language-layer/rule-content.ts";
import type { Check, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { mapContentToEngineChecks, mapHeldChecksToEngineChecks } from "./engine-checks.ts";

const FOR_OF: Check = {
  name: "for-of",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/for-of.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }],
};

describe("mapHeldChecksToEngineChecks", () => {
  it("gives each held check with the title of its held symptom and the files and lenses a reviewer reads", () => {
    const checks: readonly HeldCheck<"title" | "sourceFile" | "mayIndicate">[] = [
      {
        name: "for-of",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
        page: "loop-keyword/for-of.md",
        forms: [],
        findingSpecifics: [],
        engines: [{ name: "walker" }],
        heldSymptom: {
          title: "Loop keyword",
          sourceFile: "/install/rules/typescript/symptoms/loop-keyword.md",
          mayIndicate: [
            {
              case: {
                ruleSet: TOOL_RULE_SET,
                name: "repeats-work",
                title: "Repeats work",
                standing: "accepted",
                owes: [],
              },
              points: [
                {
                  kind: "rule",
                  rule: {
                    ruleSet: TOOL_RULE_SET,
                    name: "steps-named",
                    sourceFile: "/install/rules/rules/steps-named.md",
                    title: "Steps named",
                    principle: { ruleSet: TOOL_RULE_SET, name: "one-reason", title: "One reason" },
                    standing: "accepted",
                    lenses: ["function-first"],
                  },
                },
              ],
            },
          ],
        },
      },
    ];

    const engineChecks = mapHeldChecksToEngineChecks({ checks });

    expect(engineChecks).toEqual([
      {
        name: "for-of",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword", title: "Loop keyword" },
        engines: [{ name: "walker" }],
        review: {
          symptomFile: "/install/rules/typescript/symptoms/loop-keyword.md",
          pointFiles: ["/install/rules/rules/steps-named.md"],
          lenses: ["function-first"],
        },
      },
    ]);
  });
});

describe("mapContentToEngineChecks", () => {
  it("gives each check of the content's catalogue with the title of the symptom the content holds for it", () => {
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
    const classKeyword: Symptom = {
      ruleSet: TOOL_RULE_SET,
      name: "class-keyword",
      title: "Class keyword",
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
    const symptom = vi
      .fn<RuleContent["symptom"]>()
      .mockReturnValueOnce({ outcome: "ok", value: loopKeyword })
      .mockReturnValueOnce({ outcome: "ok", value: classKeyword });

    const engineChecks = mapContentToEngineChecks({
      content: { checks: [FOR_OF, classCheck], symptom },
    });

    expect(engineChecks).toEqual({
      outcome: "ok",
      value: [
        {
          name: "for-of",
          symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword", title: "Loop keyword" },
          engines: [{ name: "walker" }],
          review: { pointFiles: [], lenses: [] },
        },
        {
          name: "class",
          symptom: { ruleSet: TOOL_RULE_SET, name: "class-keyword", title: "Class keyword" },
          engines: [{ name: "walker" }],
          review: { pointFiles: [], lenses: [] },
        },
      ],
    });
  });

  it("fails naming the symptom a check names and the content does not hold", () => {
    const loopKeyword = { ruleSet: TOOL_RULE_SET, name: "loop-keyword" };
    const symptom = vi.fn<RuleContent["symptom"]>().mockReturnValueOnce({
      outcome: "failed",
      error: { kind: "symptom-unheld", symptom: loopKeyword },
    });

    const engineChecks = mapContentToEngineChecks({
      content: { checks: [FOR_OF], symptom },
    });

    expect(engineChecks).toEqual({
      outcome: "failed",
      error: { kind: "symptom-unheld", symptom: loopKeyword },
    });
  });
});
