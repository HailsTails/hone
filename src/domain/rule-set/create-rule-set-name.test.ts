import { describe, expect, it } from "vitest";

import { createRuleSetName } from "./create-rule-set-name.ts";

describe("createRuleSetName", () => {
  it.each(["team", "team-a", "a1"] as const)("builds rule set name %s from its text", (text) => {
    const built = createRuleSetName(text);

    expect(built).toEqual({ outcome: "ok", value: text });
  });
});
