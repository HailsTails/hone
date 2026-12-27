import { describe, expect, it } from "vitest";

import { ruleSetFaultSchema } from "./rule-set-fault-schema.ts";

describe("ruleSetFaultSchema", () => {
  it.each([
    { kind: "folder-unresolvable", ruleSet: "acme" },
    {
      kind: "clause-without-forms",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
    },
  ])("reads a rule set fault of $kind back with its data", (fault) => {
    const parsed = ruleSetFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });
});
