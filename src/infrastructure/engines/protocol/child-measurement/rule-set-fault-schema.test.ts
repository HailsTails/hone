import { describe, expect, it } from "vitest";

import { ruleSetFaultSchema } from "./rule-set-fault-schema.ts";

describe("ruleSetFaultSchema", () => {
  it.each([
    { kind: "unconverted", text: "two clauses share an id" },
    {
      kind: "clause-cases-refused",
      faults: [
        { kind: "field-refused", path: ["flag"], refusal: { kind: "missing" } },
        {
          kind: "case-layers-refused",
          sourceCase: "two-cores",
          fault: { kind: "layer-named-twice", layer: "core" },
        },
      ],
    },
    {
      kind: "fields-refused",
      fields: [
        {
          kind: "field-refused",
          path: ["clauses", 0, "editions", 1],
          refusal: { kind: "entry-out-of-order", previous: "2" },
        },
      ],
    },
    { kind: "folder-unresolvable", ruleSet: "acme" },
    {
      kind: "clause-without-piece",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
    },
    {
      kind: "clause-without-examples",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
    },
    {
      kind: "clause-without-forms",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
    },
    { kind: "path-not-in-repository", file: "helpers/a.ts" },
    { kind: "piece-module-missing", clause: "naming" },
    { kind: "name-without-clause", name: "AC-9#gone", ruleSet: "acme" },
  ])("reads a rule set fault of $kind back with its data", (fault) => {
    const parsed = ruleSetFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses a clause that is not an address", () => {
    const fault = { kind: "clause-without-piece", clause: "naming" };

    const parsed = ruleSetFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
