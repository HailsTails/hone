import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "./clause-address.ts";
import { clauseIdOf } from "./clause-id-of.ts";
import { disciplineIdOf } from "./discipline-id-of.ts";
import { createChecks } from "./engine-bindings.ts";

describe("createChecks", () => {
  it("gives each check the engines of the pieces that run it", () => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "date-used-directly" };
    const clause = {
      ruleSet: TOOL_RULE_SET,
      discipline: disciplineIdOf("CD-17"),
      clause: clauseIdOf("clock-sources"),
    };

    const checks = createChecks({
      checks: [
        {
          name: "clock-sources",
          symptom,
          page: "date-used-directly/clock-sources.md",
          clause,
          forms: [],
          findingSpecifics: [],
        },
        {
          name: "loops",
          symptom,
          page: "date-used-directly/loops.md",
          forms: [],
          findingSpecifics: [],
        },
      ],
      bindings: new Map([
        ["date-used-directly#clock-sources", [{ name: "walker" }]],
        ["date-used-directly#loops", [{ name: "walker" }, { name: "eslint" }]],
      ]),
    });

    expect(checks).toEqual({
      outcome: "ok",
      value: [
        {
          name: "clock-sources",
          symptom,
          page: "date-used-directly/clock-sources.md",
          clause,
          forms: [],
          findingSpecifics: [],
          engines: [{ name: "walker" }],
        },
        {
          name: "loops",
          symptom,
          page: "date-used-directly/loops.md",
          forms: [],
          findingSpecifics: [],
          engines: [{ name: "walker" }, { name: "eslint" }],
        },
      ],
    });
  });

  it("binds two checks that share a legacy clause independently", () => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "date-used-directly" };
    const clause = {
      ruleSet: TOOL_RULE_SET,
      discipline: disciplineIdOf("CD-17"),
      clause: clauseIdOf("clock-sources"),
    };

    const checks = createChecks({
      checks: [
        {
          name: "clock-sources",
          symptom,
          page: "date-used-directly/clock-sources.md",
          clause,
          forms: [],
          findingSpecifics: [],
        },
        {
          name: "loops",
          symptom,
          page: "date-used-directly/loops.md",
          clause,
          forms: [],
          findingSpecifics: [],
        },
      ],
      bindings: new Map([
        ["date-used-directly#clock-sources", [{ name: "walker" }]],
        ["date-used-directly#loops", [{ name: "eslint" }]],
      ]),
    });

    expect(checks).toEqual({
      outcome: "ok",
      value: [
        {
          name: "clock-sources",
          symptom,
          page: "date-used-directly/clock-sources.md",
          clause,
          forms: [],
          findingSpecifics: [],
          engines: [{ name: "walker" }],
        },
        {
          name: "loops",
          symptom,
          page: "date-used-directly/loops.md",
          clause,
          forms: [],
          findingSpecifics: [],
          engines: [{ name: "eslint" }],
        },
      ],
    });
  });

  it("refuses, naming each check no piece runs", () => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "date-used-directly" };

    const checks = createChecks({
      checks: [
        {
          name: "clock-sources",
          symptom,
          page: "date-used-directly/clock-sources.md",
          forms: [],
          findingSpecifics: [],
        },
        {
          name: "loops",
          symptom,
          page: "date-used-directly/loops.md",
          forms: [],
          findingSpecifics: [],
        },
      ],
      bindings: new Map([["date-used-directly#loops", [{ name: "eslint" }]]]),
    });

    expect(checks).toEqual({
      outcome: "failed",
      error: "no piece runs the clause of date-used-directly#clock-sources",
    });
  });
});
