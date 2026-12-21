import { describe, expect, it } from "vitest";

import { findReservedRuleSetName, findRuleSetNameCollision } from "./team-rule-set-names.ts";

describe("findReservedRuleSetName", () => {
  it.each([
    { names: ["acme", "hone"], expected: "hone" },
    { names: ["acme", "hone-web", "hone"], expected: "hone-web" },
  ])("finds the first of $names that Hone keeps for itself", ({ names, expected }) => {
    const reserved = findReservedRuleSetName({ names });

    expect(reserved).toBe(expected);
  });

  it.each([[[]], [["acme", "honest"]], [["Hone", "hone/web"]]])(
    "finds none in %j, team names and texts that are no rule set name",
    (names) => {
      const reserved = findReservedRuleSetName({ names });

      expect(reserved).toBeUndefined();
    },
  );
});

describe("findRuleSetNameCollision", () => {
  it("finds the name another extends with a hyphen, whichever is declared first", () => {
    const names = ["acme-x", "beta", "acme"];

    const collision = findRuleSetNameCollision({ names });

    expect(collision).toEqual({ name: "acme", other: "acme-x" });
  });

  it.each([[["acme", "beta"]], [["acme", "acmex"]]])("finds none in %j", (names) => {
    const collision = findRuleSetNameCollision({ names });

    expect(collision).toBeUndefined();
  });
});
