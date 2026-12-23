import { describe, expect, it } from "vitest";

import { createEslintPieceSettings } from "./eslint-piece-settings.ts";

describe("createEslintPieceSettings", () => {
  it("returns the settings a piece declares for a module rule", () => {
    const settings = { pluginNamespace: "team", rule: "no-class", pluginModule: "plugin.ts" };

    const created = createEslintPieceSettings({ settings });

    expect(created).toStrictEqual({
      outcome: "ok",
      value: { pluginNamespace: "team", rule: "no-class", pluginModule: "plugin.ts" },
    });
  });

  it("returns the settings a piece declares for a reused rule", () => {
    const settings = { pluginNamespace: "team", rule: "no-restricted-syntax", reuses: "eslint" };

    const created = createEslintPieceSettings({ settings });

    expect(created).toStrictEqual({
      outcome: "ok",
      value: { pluginNamespace: "team", rule: "no-restricted-syntax", reuses: "eslint" },
    });
  });

  it("refuses settings that name no rule", () => {
    const settings = { pluginNamespace: "team", pluginModule: "plugin.ts" };

    const created = createEslintPieceSettings({ settings });

    expect(created).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "settings-refused",
        fields: [{ kind: "field-refused", path: ["rule"], refusal: { kind: "missing" } }],
      },
    });
  });
});
