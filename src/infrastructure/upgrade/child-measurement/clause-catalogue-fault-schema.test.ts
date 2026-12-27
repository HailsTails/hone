import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { clauseCatalogueFaultSchema } from "./clause-catalogue-fault-schema.ts";

describe("clauseCatalogueFaultSchema", () => {
  it.each([
    {
      kind: "clause-listed-twice",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "clause-checked-twice",
      symptom: "rebinding",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "form-listed-twice",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
      form: "a-let",
    },
    {
      kind: "clause-unheld",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    { kind: "seen-name-unheld", name: "dead-code" },
    {
      kind: "check-out-of-sight",
      check: "loop-keyword#loops",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
      symptom: "rebinding",
    },
    {
      kind: "sighting-unchecked",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
      symptom: "rebinding",
    },
  ])("reads the fault $kind back with its data", (fault) => {
    const parsed = clauseCatalogueFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });
});
