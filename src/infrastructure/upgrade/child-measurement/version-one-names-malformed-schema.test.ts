import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { versionOneNamesMalformedSchema } from "./version-one-names-malformed-schema.ts";

describe("versionOneNamesMalformedSchema", () => {
  it.each([
    { kind: "clause-address-malformed", clause: "CD-1 first" },
    {
      kind: "check-address-malformed",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
      check: "loops",
    },
    { kind: "check-named-twice", check: "loop-keyword#loops" },
    {
      kind: "clause-listed-twice",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "check-without-anchor",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "anchor-without-check",
      clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-1", clause: "first" },
    },
    {
      kind: "clause-of-another-rule-set",
      clause: { ruleSet: { name: "acme" }, discipline: "CD-1", clause: "first" },
    },
  ])("reads the version 1 names' fault $kind back with its data", (fault) => {
    const detail = { kind: "version-one-names", faults: [fault] };

    const parsed = versionOneNamesMalformedSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });
});
