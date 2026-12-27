import { describe, expect, it } from "vitest";

import { isRuleSetName } from "./identifiers.ts";

describe("isRuleSetName", () => {
  it.each(["team", "team-a", "a1"])("accepts %j", (text) => {
    const accepted = isRuleSetName(text);

    expect(accepted).toBe(true);
  });

  it.each(["", "Team", "1a", "team_a", "team/a"])("refuses %j", (text) => {
    const refused = isRuleSetName(text);

    expect(refused).toBe(false);
  });
});
