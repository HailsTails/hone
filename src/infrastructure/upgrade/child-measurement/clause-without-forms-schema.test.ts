import { describe, expect, it } from "vitest";

import { clauseWithoutFormsSchema } from "./clause-without-forms-schema.ts";

describe("clauseWithoutFormsSchema", () => {
  it("reads the clause whose forms no piece declares back with its address", () => {
    const fault = {
      kind: "clause-without-forms",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
    };

    const parsed = clauseWithoutFormsSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses a clause that is not an address", () => {
    const fault = { kind: "clause-without-forms", clause: "naming" };

    const parsed = clauseWithoutFormsSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
