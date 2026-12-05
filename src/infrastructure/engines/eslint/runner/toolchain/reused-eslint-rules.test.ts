import { describe, expect, it, vi } from "vitest";

import { createRulesLoadedOnAccess, reusedEslintRules } from "./reused-eslint-rules.ts";

describe("reusedEslintRules", () => {
  it("holds ESLint's core rules by their ids, each with its create function", () => {
    const { rules } = reusedEslintRules;

    const reassignment = rules["no-param-reassign"];

    expect(reassignment).toEqual(
      expect.objectContaining({ meta: expect.any(Object), create: expect.any(Function) }),
    );
  });
});

describe("createRulesLoadedOnAccess", () => {
  it("holds every rule of the map under its id", () => {
    const ruleMap = new Map([
      ["no-param-reassign", { meta: { type: "suggestion" } }],
      ["no-shadow", { meta: { type: "problem" } }],
    ]);

    const { rules } = createRulesLoadedOnAccess({ ruleMap });

    expect(rules).toEqual({
      "no-param-reassign": { meta: { type: "suggestion" } },
      "no-shadow": { meta: { type: "problem" } },
    });
  });

  it("loads from the map only the rule that is read", () => {
    const reassignment = { meta: { type: "suggestion" } };
    const ruleMap = new Map([
      ["no-param-reassign", reassignment],
      ["no-shadow", { meta: { type: "suggestion" } }],
    ]);
    const loaded = vi.spyOn(ruleMap, "get");
    const { rules } = createRulesLoadedOnAccess({ ruleMap });

    const read = rules["no-param-reassign"];

    expect({ read, loaded: loaded.mock.calls }).toEqual({
      read: reassignment,
      loaded: [["no-param-reassign"]],
    });
  });
});
