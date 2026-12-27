import { describe, expect, it } from "vitest";

import type {
  CheckSettingRefused,
  SettingDeclarationRefused,
} from "../../../domain/settings/check-settings/check-setting-refusal.ts";
import {
  DECLARED_SETTING_FIELDS,
  mapCheckSettingRefusedToFields,
  mapSettingDeclarationRefusedToFields,
} from "./check-setting-refusal-fields.ts";
import { mapFailureToText } from "./failure-fields-table.ts";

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

  it("gives the setting and what was written in place of a located pattern", () => {
    const refused: CheckSettingRefused = {
      kind: "check-setting-refused",
      check: "untracked-escape#directive-pointers",
      refusal: {
        kind: "not-a-located-pattern-list",
        setting: "trackerPatterns",
        given: { pattern: "^a$", path: 7 },
      },
    };

    const fields = mapCheckSettingRefusedToFields({ refused });

    expect(fields).toEqual([
      expect.stringContaining("untracked-escape#directive-pointers"),
      "trackerPatterns",
      expect.any(String),
      '{"pattern":"^a$","path":7}',
    ]);
  });

  it("gives the check an edition was refused on, with the editions its piece declares", () => {
    const refused: CheckSettingRefused = {
      kind: "check-setting-refused",
      check: "loop-keyword#loops",
      refusal: { kind: "edition-undeclared", declared: ["4", "7"] },
    };

    const fields = mapCheckSettingRefusedToFields({ refused });

    expect(fields).toEqual([
      expect.stringContaining("loop-keyword#loops"),
      "edition",
      expect.any(String),
      '"4", "7"',
    ]);
  });
});

describe("DECLARED_SETTING_FIELDS", () => {
  it.each([
    {
      refusal: { kind: "edition-undeclared", declared: ["4", "7"] },
      carried: /^edition .*"4", "7"$/u,
    },
    { refusal: { kind: "settings-not-taken" }, carried: /./u },
    {
      refusal: { kind: "setting-not-taken", setting: "module", taken: ["allowedNames", "style"] },
      carried: /\bmodule\b.*\ballowedNames, style$/u,
    },
    {
      refusal: { kind: "setting-of-another-kind", setting: "allowedNames", expected: "array" },
      carried: /^allowedNames\b.*\ban array\b/u,
    },
    {
      refusal: { kind: "setting-not-a-choice", setting: "style", choices: ["plain", 4] },
      carried: /^style\b.*"plain", 4$/u,
    },
  ] as const)("gives a $refusal.kind refusal with the data it carries", ({ refusal, carried }) => {
    const text = mapFailureToText({
      table: DECLARED_SETTING_FIELDS,
      wording: { failure: refusal },
    });

    expect(text).toMatch(carried);
  });
});

describe("mapSettingDeclarationRefusedToFields", () => {
  it.each([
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
  ] as const)(
    "gives the check and what a $refusal.kind refusal carries",
    ({ refusal, carried }) => {
      const refused: SettingDeclarationRefused = {
        kind: "setting-declaration-refused",
        check: "team-let#let",
        refusal,
      };

      const fields = mapSettingDeclarationRefusedToFields({ refused });

      expect(fields).toEqual(
        expect.arrayContaining([expect.stringContaining("team-let#let"), ...carried]),
      );
    },
  );
});
