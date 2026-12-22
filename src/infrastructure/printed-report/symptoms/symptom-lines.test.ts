import { describe, expect, it, vi } from "vitest";

import type { ShownPathOf } from "../../../application/ports/installation/shown-path-of.ts";
import type { Principle, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { mapSymptomToLine, mapSymptomUnheldToText } from "./symptom-lines.ts";

const TESTS_ARE_OURS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "tests-are-ours",
  title: "Tests are ours",
};

const ONE_PLACE_DECIDES: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "one-place-decides",
  title: "One place decides",
};

describe("mapSymptomToLine", () => {
  it("names a symptom's title, what it may indicate, where the breach sits, its recipe and its own page", () => {
    const symptom: Symptom = {
      ruleSet: TOOL_RULE_SET,
      name: "date-used-directly",
      title: "Date used directly",
      seen: "Any use of `Date` outside the places that handle dates.",
      mayIndicate: [
        {
          case: {
            ruleSet: TOOL_RULE_SET,
            name: "needs-the-current-time-a-random-value-a-new-id-or-an-outside-ordering",
            title: "Needs the current time, a random value, a new id or an outside ordering",
            standing: "accepted",
            owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
          },
          points: [
            {
              kind: "rule",
              rule: {
                ruleSet: TOOL_RULE_SET,
                name: "ports-declared-inside",
                title: "Ports declared inside",
                principle: ONE_PLACE_DECIDES,
                standing: "accepted",
              },
            },
            { kind: "principle", principle: TESTS_ARE_OURS },
          ],
        },
        {
          case: {
            ruleSet: TOOL_RULE_SET,
            name: "does-one-job",
            title: "Does one job",
            standing: "accepted",
            owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
          },
          points: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
        },
      ],
      breachUsuallySits: "in the unit that should be passed the time, often a doer doing two jobs",
      recipes: [
        {
          ruleSet: TOOL_RULE_SET,
          name: "world-values-through-a-port",
          title: "World values through a port",
          standing: "accepted",
          reason: { text: "the world reaches a unit through a port", standing: "accepted" },
        },
      ],
      correctUses: [],
      sourceFile: "/install/rules/typescript/symptoms/date-used-directly.md",
    };

    const line = mapSymptomToLine({ symptom, showPage: ({ target }) => target });

    expect(line).toMatch(
      /^date-used-directly: Date used directly\b.*\bneeds the current time, a random value, a new id or an outside ordering\b.*\bPorts declared inside\b.*\bTests are ours\b.*\bdoes one job\b.*\bOne place decides\b.*\bin the unit that should be passed the time, often a doer doing two jobs\b.*\bRecipe\b.*\bWorld values through a port\b.*\/install\/rules\/typescript\/symptoms\/date-used-directly\.md$/u,
    );
  });

  it("names several recipes when the symptom has them, and no page when it has none", () => {
    const symptom: Symptom = {
      ruleSet: TOOL_RULE_SET,
      name: "branch-in-a-test",
      title: "Branch in a test",
      seen: "`if` in a test file.",
      mayIndicate: [
        {
          case: {
            ruleSet: TOOL_RULE_SET,
            name: "checks-a-value-that-may-be-one-of-several-outcomes",
            title: "Checks a value that may be one of several outcomes",
            standing: "accepted",
            owes: [{ kind: "principle", principle: TESTS_ARE_OURS }],
          },
          points: [
            {
              kind: "rule",
              rule: {
                ruleSet: TOOL_RULE_SET,
                name: "straight-through-tests",
                title: "Straight-through tests",
                principle: TESTS_ARE_OURS,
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
      breachUsuallySits:
        "in the unit's output type, where optional or loose shapes force the test to branch",
      recipes: [
        {
          ruleSet: TOOL_RULE_SET,
          name: "assert-to-narrow",
          title: "Assert to narrow",
          standing: "accepted",
          reason: { text: "it narrows the type", standing: "accepted" },
        },
        {
          ruleSet: TOOL_RULE_SET,
          name: "it-each-over-typed-rows",
          title: "it.each over typed rows",
          standing: "accepted",
          reason: { text: "each row is a case", standing: "accepted" },
        },
      ],
      correctUses: [],
    };

    const line = mapSymptomToLine({ symptom, showPage: ({ target }) => target });

    expect(line).toMatch(
      /^branch-in-a-test: Branch in a test\b.*\bchecks a value that may be one of several outcomes\b.*\bStraight-through tests\b.*\bNo hidden effects\b.*\bin the unit's output type, where optional or loose shapes force the test to branch\b.*\bRecipes\b.*\bAssert to narrow\b.*\bit\.each over typed rows\W*$/u,
    );
  });

  it("shows the team symptom's own Markdown page", () => {
    const showPage = vi
      .fn<ShownPathOf>()
      .mockReturnValue("team-rules/rules/typescript/symptoms/claimed-type.md");
    const symptom: Symptom = {
      ruleSet: TOOL_RULE_SET,
      name: "claimed-type",
      title: "Claimed type",
      seen: "A cast.",
      mayIndicate: [
        {
          case: {
            ruleSet: TOOL_RULE_SET,
            name: "gives-a-value-its-type",
            title: "Gives a value its type",
            standing: "accepted",
            owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
          },
          situation: "or needs it narrower",
          points: [
            {
              kind: "rule",
              rule: {
                ruleSet: TOOL_RULE_SET,
                name: "declared-not-asserted",
                title: "Declared, not asserted",
                principle: ONE_PLACE_DECIDES,
                standing: "accepted",
              },
            },
          ],
        },
      ],
      breachUsuallySits: "at the producer",
      recipes: [],
      correctUses: [
        {
          situation: "a schema proves the type",
          kind: {
            name: "authorised-location",
            title: "Authorised location",
            phrase: "an authorised location",
            todaysFormat: "authorised-location",
          },
          binds: [],
        },
      ],
      sourceFile: "/repo/team-rules/rules/typescript/symptoms/claimed-type.md",
    };

    const line = mapSymptomToLine({ symptom, showPage });

    expect(showPage).toHaveBeenCalledWith({
      target: "/repo/team-rules/rules/typescript/symptoms/claimed-type.md",
    });
    expect(line).toMatch(
      /^claimed-type: Claimed type\b.*\bgives a value its type\b.*\bor needs it narrower\b.*\bDeclared, not asserted\b.*\bat the producer\.[^.:;]*\bteam-rules\/rules\/typescript\/symptoms\/claimed-type\.md$/u,
    );
  });
});

describe("mapSymptomUnheldToText", () => {
  it("names the symptom no catalogue holds", () => {
    const failure = {
      kind: "symptom-unheld",
      symptom: { ruleSet: TOOL_RULE_SET, name: "console-output" },
    } as const;

    const text = mapSymptomUnheldToText({ failure });

    expect(text).toEqual(expect.stringMatching(/^console-output\b./u));
  });
});
