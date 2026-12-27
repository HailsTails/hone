import { describe, expect, it } from "vitest";

import { CHECK_SETTINGS_LISTINGS } from "../../../../domain/settings/check-choices.ts";
import { versionOneSettingsFaultSchema } from "./version-one-settings-fault-schema.ts";

describe("versionOneSettingsFaultSchema", () => {
  it.each([
    { kind: "field-refused", path: ["clauses"], refusal: { kind: "missing" } },
    { kind: "waived-clauses-removed" },
    { kind: "assessment-unknown", concern: "lint", taken: ["forfeiture"] },
    {
      kind: "clause-settings-given-twice",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
    },
    {
      kind: "clause-setting-refused",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
      refusal: { kind: "setting-not-taken", setting: "module", taken: ["style"] },
    },
  ])("reads a version 1 settings fault of $kind back with its data", (fault) => {
    const parsed = versionOneSettingsFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it.each(CHECK_SETTINGS_LISTINGS)("reads back settings of a clause listed as %s", (listing) => {
    const fault = {
      kind: "settings-of-unrun-clause",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
      listing,
    };

    const parsed = versionOneSettingsFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses settings of a clause that runs", () => {
    const fault = {
      kind: "settings-of-unrun-clause",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
      listing: "run",
    };

    const parsed = versionOneSettingsFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
