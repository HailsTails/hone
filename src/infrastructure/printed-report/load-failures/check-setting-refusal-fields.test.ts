import { describe, expect, it } from "vitest";

import type {
  CheckSettingRefused,
  SettingDeclarationRefused,
} from "../../../domain/settings/clause-settings/check-setting-refusal.ts";
import {
  mapCheckSettingRefusedToFields,
  mapSettingDeclarationRefusedToFields,
} from "./check-setting-refusal-fields.ts";

describe("mapCheckSettingRefusedToFields", () => {
  it("gives the check, the setting, the refused entry and the engine's own text", () => {
    const refused: CheckSettingRefused = {
      kind: "check-setting-refused",
      check: "loop-keyword#loops",
      refusal: {
        kind: "not-a-pattern",
        setting: "trackerPatterns",
        entry: "(",
        engine: { kind: "parser-text", parser: "regular-expression", text: "unterminated group" },
      },
    };

    const fields = mapCheckSettingRefusedToFields({ refused });

    expect(fields).toEqual([
      expect.stringContaining("loop-keyword#loops"),
      "trackerPatterns",
      expect.any(String),
      '"("',
      expect.any(String),
      "unterminated group",
    ]);
  });
});

describe("mapSettingDeclarationRefusedToFields", () => {
  it.each<{
    readonly refusal: SettingDeclarationRefused["refusal"];
    readonly carried: readonly string[];
  }>([
    {
      refusal: {
        kind: "kind-disagrees",
        setting: "banned",
        declared: "text-list",
        implementation: "pattern-list",
      },
      carried: ["banned", "text-list,", "pattern-list"],
    },
    {
      refusal: { kind: "choices-on-a-list", setting: "banned", settingKind: "text-list" },
      carried: ["banned", "text-list"],
    },
    {
      refusal: {
        kind: "default-refused",
        refusal: { kind: "not-a-text-list", setting: "banned" },
      },
      carried: ["banned"],
    },
  ])("gives the check and what a $refusal.kind refusal carries", ({ refusal, carried }) => {
    const refused: SettingDeclarationRefused = {
      kind: "setting-declaration-refused",
      check: "team-let#let",
      refusal,
    };

    const fields = mapSettingDeclarationRefusedToFields({ refused });

    expect(fields).toEqual(
      expect.arrayContaining([expect.stringContaining("team-let#let"), ...carried]),
    );
  });
});
