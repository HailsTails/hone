import { describe, expect, it } from "vitest";

import type { ExceptionsFileFault } from "../../../domain/records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { versionOneMalformedDetailSchema } from "./version-one-malformed-detail-schema.ts";

describe("versionOneMalformedDetailSchema", () => {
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

    const parsed = versionOneMalformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });

  it("reads the faults of the version 1 settings back whole", () => {
    const detail = {
      kind: "version-one-settings",
      faults: [
        { kind: "field-refused", path: ["clauses"], refusal: { kind: "missing" } },
        { kind: "assessment-unknown", concern: "lint", taken: ["forfeiture"] },
      ],
    };

    const parsed = versionOneMalformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });

  it.each<ExceptionsFileFault>([
    { kind: "field-refused", path: ["exceptions", 0, "clause"], refusal: { kind: "missing" } },
    {
      kind: "record-misplaced",
      index: 2,
      record: "clause-wide-carve-out",
      clause: "CD-19#boundaries",
      belongsIn: "held/clause-wide-carve-outs/cd-19.json",
    },
    {
      kind: "outside-record-folders",
      exceptionsFolder: "config/held",
      recordFolders: ["file-carve-outs"],
      extension: ".json",
    },
  ])("reads the version 1 records file fault $kind back whole", (fault) => {
    const detail = { kind: "exceptions-file", faults: [fault] };

    const parsed = versionOneMalformedDetailSchema.safeParse(detail);

    expect(parsed).toEqual({ success: true, data: detail });
  });
});
