import { assert, describe, expect, it } from "vitest";

import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import type { ClauseSettingDeclarations } from "../../../domain/rule-set/rule-set-types.ts";
import type { ClauseSettingValues } from "../../../domain/runner/runner-module-types.ts";
import type { ClauseSettingsFault } from "../../../domain/settings/selection/version-one-settings-fault.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import { clauseSettingsSchema, mapGivenToClauseSettings } from "./clause-settings.ts";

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

  it("refuses a key that is not a clause address, naming the form it needs", () => {
    const read = readDocumentFields({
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
    const read = readDocumentFields({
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
    const namingConvention = createClauseAddress("CD-6#naming-convention");
    assert(namingConvention.outcome === "ok");

    const settled = mapGivenToClauseSettings({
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

    const settled = mapGivenToClauseSettings({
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
    readonly createFault: (place: { readonly clause: ClauseAddress }) => ClauseSettingsFault;
  }>([
    {
      name: "a piece that declares no keys",
      declarations: {},
      given: { convention: "camelCase" },
      createFault: (place) => ({ kind: "clause-takes-no-settings", ...place }),
    },
    {
      name: "an undeclared key",
      declarations: DECLARATIONS,
      given: { naming: "camelCase" },
      createFault: (place) => ({
        kind: "setting-not-taken",
        ...place,
        setting: "naming",
        taken: ["confinedPackages", "convention"],
      }),
    },
    {
      name: "an undeclared key that every object has",
      declarations: DECLARATIONS,
      given: { toString: "camelCase" },
      createFault: (place) => ({
        kind: "setting-not-taken",
        ...place,
        setting: "toString",
        taken: ["confinedPackages", "convention"],
      }),
    },
    {
      name: "the first of two undeclared keys",
      declarations: DECLARATIONS,
      given: { naming: "camelCase", folders: [] },
      createFault: (place) => ({
        kind: "setting-not-taken",
        ...place,
        setting: "naming",
        taken: ["confinedPackages", "convention"],
      }),
    },
    {
      name: "a value of another JSON kind than the default",
      declarations: DECLARATIONS,
      given: { confinedPackages: "eslint" },
      createFault: (place) => ({
        kind: "setting-of-another-kind",
        ...place,
        setting: "confinedPackages",
        expected: "array",
      }),
    },
    {
      name: "a value outside the choices",
      declarations: DECLARATIONS,
      given: { convention: "kebab-case" },
      createFault: (place) => ({
        kind: "setting-not-a-choice",
        ...place,
        setting: "convention",
        choices: ["camelCase", "snake_case"],
      }),
    },
  ])(
    "refuses $name, naming the clause, the key and what is accepted",
    ({ declarations, given, createFault }) => {
      const namingConvention = createClauseAddress("CD-6#naming-convention");
      assert(namingConvention.outcome === "ok");
      const fault = createFault({ clause: namingConvention.value });

      const settled = mapGivenToClauseSettings({
        address: namingConvention.value,
        declarations,
        given,
      });

      expect(settled).toEqual({ outcome: "failed", error: fault });
    },
  );
});
