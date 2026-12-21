import { assert, describe, expect, it } from "vitest";

import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import type { ClauseSettingDeclarations } from "../../../domain/rule-set/rule-set-types.ts";
import type { ClauseSettingValues } from "../../../domain/runner/runner-module-types.ts";
import { clauseSettingsSchema, settledClauseSettings } from "./clause-settings.ts";

const DECLARATIONS: ClauseSettingDeclarations = {
  confinedPackages: { default: [] },
  convention: { default: "camelCase", choices: ["camelCase", "snake_case"] },
};

describe("clauseSettingsSchema", () => {
  it("reads each clause address with its settings object", () => {
    const parsed = clauseSettingsSchema.parse({
      "CD-19#import-boundaries": { confinedPackages: ["eslint"] },
    });

    expect(parsed).toEqual([
      [
        { ruleSet: "hone", discipline: "CD-19", clause: "import-boundaries" },
        { confinedPackages: ["eslint"] },
      ],
    ]);
  });

  it.each([
    { name: "a key that is not a clause address", settings: { "CD-19 import-boundaries": {} } },
    { name: "settings that are not an object", settings: { "CD-19#import-boundaries": "eslint" } },
  ])("refuses $name", ({ settings }) => {
    const parsed = clauseSettingsSchema.safeParse(settings);

    expect(parsed.success).toBe(false);
  });
});

describe("settledClauseSettings", () => {
  it("is the declared defaults when the repository gives none", () => {
    const namingConvention = createClauseAddress("CD-6#naming-convention");
    assert(namingConvention.outcome === "ok");

    const settled = settledClauseSettings({
      address: namingConvention.value,
      declarations: DECLARATIONS,
      given: undefined,
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: { confinedPackages: [], convention: "camelCase" },
    });
  });

  it("replaces only the keys the repository gives", () => {
    const namingConvention = createClauseAddress("CD-6#naming-convention");
    assert(namingConvention.outcome === "ok");

    const settled = settledClauseSettings({
      address: namingConvention.value,
      declarations: DECLARATIONS,
      given: { convention: "snake_case" },
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: { confinedPackages: [], convention: "snake_case" },
    });
  });

  it.each<{
    readonly name: string;
    readonly declarations: ClauseSettingDeclarations;
    readonly given: ClauseSettingValues;
    readonly error: string;
  }>([
    {
      name: "a piece that declares no keys",
      declarations: {},
      given: { convention: "camelCase" },
      error: "clauseSettings for CD-6#naming-convention: its piece takes no settings",
    },
    {
      name: "an undeclared key",
      declarations: DECLARATIONS,
      given: { naming: "camelCase" },
      error:
        "clauseSettings for CD-6#naming-convention: its piece takes no naming; it takes confinedPackages, convention",
    },
    {
      name: "a value of another JSON kind than the default",
      declarations: DECLARATIONS,
      given: { confinedPackages: "eslint" },
      error:
        "clauseSettings for CD-6#naming-convention: confinedPackages must be an array, as its default is",
    },
    {
      name: "a value outside the choices",
      declarations: DECLARATIONS,
      given: { convention: "kebab-case" },
      error:
        'clauseSettings for CD-6#naming-convention: convention must be one of "camelCase", "snake_case"',
    },
  ])(
    "refuses $name, naming the clause, the key and what is accepted",
    ({ declarations, given, error }) => {
      const namingConvention = createClauseAddress("CD-6#naming-convention");
      assert(namingConvention.outcome === "ok");

      const settled = settledClauseSettings({
        address: namingConvention.value,
        declarations,
        given,
      });

      expect(settled).toEqual({ outcome: "failed", error });
    },
  );
});
