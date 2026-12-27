import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createEslintPieceSettings } from "./eslint-piece-settings.ts";

describe("createEslintPieceSettings", () => {
  it("returns the settings a piece declares for a module rule", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = { pluginNamespace: "team", rule: "no-class", pluginModule: "plugin.ts" };

    const created = createEslintPieceSettings({ settings, edition: firstEdition.value });

    expect(created).toStrictEqual({
      outcome: "ok",
      value: { pluginNamespace: "team", rule: "no-class", pluginModule: "plugin.ts" },
    });
  });

  it("returns the settings a piece declares for a reused rule", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = { pluginNamespace: "team", rule: "no-restricted-syntax", reuses: "eslint" };

    const created = createEslintPieceSettings({ settings, edition: firstEdition.value });

    expect(created).toStrictEqual({
      outcome: "ok",
      value: { pluginNamespace: "team", rule: "no-restricted-syntax", reuses: "eslint" },
    });
  });

  it.each([
    { edition: "2", reuses: "typescript-eslint" },
    { edition: "3", reuses: "typescript-eslint-extended" },
    { edition: "4", reuses: "typescript-eslint-extended" },
  ] as const)("reuses the source edition $edition reaches", ({ edition, reuses }) => {
    const bound = createEdition(edition);
    assert(bound.outcome === "ok");
    const third = createEdition("3");
    assert(third.outcome === "ok");
    const settings = {
      pluginNamespace: "hone-name-off-its-casing",
      rule: "naming-convention",
      reuses: "typescript-eslint",
      reusesByEdition: { "3": "typescript-eslint-extended" },
    };

    const created = createEslintPieceSettings({ settings, edition: bound.value });

    expect(created).toStrictEqual({
      outcome: "ok",
      value: {
        pluginNamespace: "hone-name-off-its-casing",
        rule: "naming-convention",
        reuses,
        reusesByEdition: new Map([[third.value, "typescript-eslint-extended"]]),
      },
    });
  });

  it.each([
    {
      reusesByEdition: { "3": "typescript-eslint-wider" },
      path: ["reusesByEdition", "3"],
      refusal: {
        kind: "value-not-allowed",
        allowed: ["eslint", "typescript-eslint", "typescript-eslint-extended"],
      },
    },
    {
      reusesByEdition: { third: "typescript-eslint-extended" },
      path: ["reusesByEdition", "third"],
      refusal: { kind: "text-misformed", form: "edition" },
    },
  ])("refuses per-edition sources $reusesByEdition", ({ reusesByEdition, path, refusal }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = {
      pluginNamespace: "hone-name-off-its-casing",
      rule: "naming-convention",
      reuses: "typescript-eslint",
      reusesByEdition,
    };

    const created = createEslintPieceSettings({ settings, edition: firstEdition.value });

    expect(created).toStrictEqual({
      outcome: "failed",
      error: { kind: "settings-refused", fields: [{ kind: "field-refused", path, refusal }] },
    });
  });

  it("refuses settings that name no rule", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = { pluginNamespace: "team", pluginModule: "plugin.ts" };

    const created = createEslintPieceSettings({ settings, edition: firstEdition.value });

    expect(created).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "settings-refused",
        fields: [{ kind: "field-refused", path: ["rule"], refusal: { kind: "missing" } }],
      },
    });
  });
});
