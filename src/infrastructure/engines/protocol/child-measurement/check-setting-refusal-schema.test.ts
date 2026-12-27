import { describe, expect, it } from "vitest";

import { JSON_KINDS } from "../../../../domain/settings/json-values/json-kind.ts";
import {
  checkSettingRefusedSchema,
  declaredSettingRefusalSchema,
  settingDeclarationRefusedSchema,
} from "./check-setting-refusal-schema.ts";

describe("checkSettingRefusedSchema", () => {
  it.each([
    { kind: "not-a-text-list", setting: "banned" },
    {
      kind: "not-a-pattern",
      setting: "trackerPatterns",
      entry: "(",
      engine: { kind: "parser-text", parser: "regular-expression", text: "unterminated group" },
    },
    {
      kind: "not-a-located-pattern-list",
      setting: "trackerPatterns",
      given: { pattern: "^a$", path: 7 },
    },
    { kind: "edition-undeclared", declared: ["1", "2"] },
    { kind: "settings-not-taken" },
    { kind: "setting-not-taken", setting: "module", taken: ["style"] },
    {
      kind: "setting-not-a-choice",
      setting: "style",
      choices: ["plain", 4, null, ["held"], { nested: true }],
    },
  ])("reads a $kind refusal back with its data", (refusal) => {
    const refused = { kind: "check-setting-refused", check: "loop-keyword#loops", refusal };

    const parsed = checkSettingRefusedSchema.safeParse(refused);

    expect(parsed).toEqual({ success: true, data: refused });
  });
});

describe("declaredSettingRefusalSchema", () => {
  it.each(JSON_KINDS)("reads back a setting that must be of the kind %s", (expected) => {
    const refusal = { kind: "setting-of-another-kind", setting: "style", expected };

    const parsed = declaredSettingRefusalSchema.safeParse(refusal);

    expect(parsed).toEqual({ success: true, data: refusal });
  });
});

describe("settingDeclarationRefusedSchema", () => {
  it.each([
    {
      kind: "kind-disagrees",
      setting: "banned",
      declared: "text-list",
      implementation: "pattern-list",
    },
    { kind: "choices-on-a-list", setting: "banned", settingKind: "text-list" },
    { kind: "default-refused", refusal: { kind: "not-a-text-list", setting: "banned" } },
  ])("reads a $kind refusal back with its data", (refusal) => {
    const refused = { kind: "setting-declaration-refused", check: "team-let#let", refusal };

    const parsed = settingDeclarationRefusedSchema.safeParse(refused);

    expect(parsed).toEqual({ success: true, data: refused });
  });

  it("refuses choices on a value setting", () => {
    const refused = {
      kind: "setting-declaration-refused",
      check: "team-let#let",
      refusal: { kind: "choices-on-a-list", setting: "banned", settingKind: "value" },
    };

    const parsed = settingDeclarationRefusedSchema.safeParse(refused);

    expect(parsed.success).toBe(false);
  });
});
