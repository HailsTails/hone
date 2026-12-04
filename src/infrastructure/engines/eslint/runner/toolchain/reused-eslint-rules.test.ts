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
  it("names every rule of the map and loads from it only the rule that is read", () => {
    const reassignment = { meta: { type: "suggestion" } };
    const ruleMap = new Map([
      ["no-param-reassign", reassignment],
      ["no-shadow", { meta: { type: "suggestion" } }],
    ]);
    const loaded = vi.spyOn(ruleMap, "get");
    const { rules } = createRulesLoadedOnAccess(ruleMap);

    const names = Object.keys(rules);
    const read = rules["no-param-reassign"];

    expect({ names, read, loaded: loaded.mock.calls }).toEqual({
      names: ["no-param-reassign", "no-shadow"],
      read: reassignment,
      loaded: [["no-param-reassign"]],
    });
  });
});
