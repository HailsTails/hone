import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/rule-set-facts.ts";
import { createReviewSources } from "./review-sources.ts";

describe("createReviewSources", () => {
  it("gives the symptom's file, each pointed rule's and principle's file once, and their lenses once in the order the points give them", () => {
    const rule = {
      ruleSet: TOOL_RULE_SET,
      name: "one-reason-per-module",
      sourceFile: "/install/rules/rules/one-reason-per-module.md",
      title: "One reason per module",
      principle: { ruleSet: TOOL_RULE_SET, name: "one-reason", title: "One reason" },
      standing: "accepted",
      lenses: ["naming", "ports-handed-in"],
    } as const;
    const symptom = {
      sourceFile: "/install/rules/typescript/symptoms/duplicate-decision.md",
      mayIndicate: [
        {
          case: {
            ruleSet: TOOL_RULE_SET,
            name: "does-one-job",
            title: "Does one job",
            standing: "accepted",
            owes: [],
          },
          points: [
            { kind: "rule", rule },
            {
              kind: "principle",
              principle: {
                ruleSet: TOOL_RULE_SET,
                name: "no-hidden-effects",
                sourceFile: "/install/rules/principles/no-hidden-effects.md",
                title: "No hidden effects",
                lenses: ["function-first", "naming"],
              },
            },
          ],
        },
        {
          case: {
            ruleSet: TOOL_RULE_SET,
            name: "names-something",
            title: "Names something",
            standing: "accepted",
            owes: [],
          },
          points: [{ kind: "rule", rule }],
        },
      ],
    } as const;

    const sources = createReviewSources({ symptom });

    expect(sources).toEqual({
      symptomFile: "/install/rules/typescript/symptoms/duplicate-decision.md",
      pointFiles: [
        "/install/rules/rules/one-reason-per-module.md",
        "/install/rules/principles/no-hidden-effects.md",
      ],
      lenses: ["naming", "ports-handed-in", "function-first"],
    });
  });

  it("leaves out the symptom's file, a point's file and a point's lenses where the catalogue holds none", () => {
    const symptom = {
      mayIndicate: [
        {
          case: {
            ruleSet: TOOL_RULE_SET,
            name: "does-one-job",
            title: "Does one job",
            standing: "accepted",
            owes: [],
          },
          points: [
            {
              kind: "rule",
              rule: {
                ruleSet: TOOL_RULE_SET,
                name: "one-reason-per-module",
                title: "One reason per module",
                principle: { ruleSet: TOOL_RULE_SET, name: "one-reason", title: "One reason" },
                standing: "accepted",
              },
            },
            {
              kind: "principle",
              principle: {
                ruleSet: TOOL_RULE_SET,
                name: "no-hidden-effects",
                title: "No hidden effects",
              },
            },
          ],
        },
      ],
    } as const;

    const sources = createReviewSources({ symptom });

    expect(sources).toEqual({ pointFiles: [], lenses: [] });
  });
});
