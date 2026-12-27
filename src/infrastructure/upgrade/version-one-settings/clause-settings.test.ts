import { describe, expect, it } from "vitest";

import type { CheckSettingDeclarations } from "../../../domain/rule-set/rule-set-types.ts";
import { readVersionOneDocumentFields } from "../version-one-rule-sets/version-one-document-fields.ts";
import { clauseSettingsSchema, mapGivenToClauseSettings } from "./clause-settings.ts";

const DECLARATIONS: CheckSettingDeclarations = {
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

  it("refuses a key that is not a clause address, naming the form it needs", () => {
    const read = readVersionOneDocumentFields({
      schema: clauseSettingsSchema,
      document: { "CD-19 import-boundaries": {} },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["CD-19 import-boundaries"],
          refusal: { kind: "text-misformed", form: "clause-address" },
        },
      ],
    });
  });

  it("refuses settings that are not an object", () => {
    const read = readVersionOneDocumentFields({
      schema: clauseSettingsSchema,
      document: { "CD-19#import-boundaries": "eslint" },
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["CD-19#import-boundaries"],
          refusal: { kind: "wrong-type", type: "object" },
        },
      ],
    });
  });
});

describe("mapGivenToClauseSettings", () => {
  it("is the declared defaults when the repository gives none", () => {
    const settled = mapGivenToClauseSettings({
      declarations: DECLARATIONS,
      given: undefined,
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: { confinedPackages: [], convention: "camelCase" },
    });
  });

  it("replaces only the keys the repository gives", () => {
    const settled = mapGivenToClauseSettings({
      declarations: DECLARATIONS,
      given: { convention: "snake_case" },
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: { confinedPackages: [], convention: "snake_case" },
    });
  });

  it.each([
    {
      name: "a piece that declares no keys",
      declarations: {},
      given: { convention: "camelCase" },
      refusal: { kind: "settings-not-taken" },
    },
    {
      name: "an undeclared key",
      declarations: DECLARATIONS,
      given: { naming: "camelCase" },
      refusal: {
        kind: "setting-not-taken",
        setting: "naming",
        taken: ["confinedPackages", "convention"],
      },
    },
    {
      name: "the first of two undeclared keys",
      declarations: DECLARATIONS,
      given: { naming: "camelCase", folders: [] },
      refusal: {
        kind: "setting-not-taken",
        setting: "naming",
        taken: ["confinedPackages", "convention"],
      },
    },
    {
      name: "a value of another JSON kind than the default",
      declarations: DECLARATIONS,
      given: { confinedPackages: "eslint" },
      refusal: {
        kind: "setting-of-another-kind",
        setting: "confinedPackages",
        expected: "array",
      },
    },
    {
      name: "a value outside the choices",
      declarations: DECLARATIONS,
      given: { convention: "kebab-case" },
      refusal: {
        kind: "setting-not-a-choice",
        setting: "convention",
        choices: ["camelCase", "snake_case"],
      },
    },
  ] as const)(
    "refuses $name, naming the key and what is accepted",
    ({ declarations, given, refusal }) => {
      const settled = mapGivenToClauseSettings({
        declarations,
        given,
      });

      expect(settled).toEqual({ outcome: "failed", error: refusal });
    },
  );

  it("refuses an undeclared key that every object has", () => {
    const settled = mapGivenToClauseSettings({
      declarations: DECLARATIONS,
      given: { toString: "camelCase" },
    });

    expect(settled).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-not-taken",
        setting: "toString",
        taken: ["confinedPackages", "convention"],
      },
    });
  });
});
