import { describe, expect, it } from "vitest";

import { RULE_WITHOUT_SOURCE } from "./rule-without-source.ts";

describe("RULE_WITHOUT_SOURCE", () => {
  it("visits no node, so it reports nothing wherever it is switched on", () => {
    const rule = RULE_WITHOUT_SOURCE;

    const visitor = rule.create({});

    expect(visitor).toEqual({});
  });
});
