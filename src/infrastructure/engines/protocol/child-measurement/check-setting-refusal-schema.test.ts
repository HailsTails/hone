import { describe, expect, it } from "vitest";

import {
  checkSettingRefusedSchema,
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
  ])("reads a $kind refusal back with its data", (refusal) => {
    const refused = { kind: "check-setting-refused", check: "loop-keyword#loops", refusal };

    const parsed = checkSettingRefusedSchema.safeParse(refused);

    expect(parsed).toEqual({ success: true, data: refused });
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
