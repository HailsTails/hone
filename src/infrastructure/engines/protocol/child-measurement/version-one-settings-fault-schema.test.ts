import { describe, expect, it } from "vitest";

import { CHECK_SETTINGS_LISTINGS } from "../../../../domain/settings/check-choices.ts";
import { JSON_KINDS } from "../../../../domain/settings/json-values/json-kind.ts";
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
      kind: "clause-takes-no-settings",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
    },
    {
      kind: "setting-not-taken",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
      setting: "module",
      taken: ["style"],
    },
    {
      kind: "setting-not-a-choice",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
      setting: "style",
      choices: ["plain", 4, null, ["held"], { nested: true }],
    },
  ])("reads a version 1 settings fault of $kind back with its data", (fault) => {
    const parsed = versionOneSettingsFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it.each(JSON_KINDS)("reads back a setting that must be of the kind %s", (expected) => {
    const fault = {
      kind: "setting-of-another-kind",
      clause: { ruleSet: "hone", discipline: "CD-6", clause: "naming" },
      setting: "style",
      expected,
    };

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
