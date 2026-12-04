import { describe, expect, it } from "vitest";

import { mapPieceSettingsToReusedSources } from "./requested-sources.ts";

describe("mapPieceSettingsToReusedSources", () => {
  it("names each package the pieces reuse once, and nothing for a piece with its own module or unreadable settings", () => {
    const settings = [
      { pluginNamespace: "hone-cd1", rule: "max-params", reuses: "typescript-eslint" },
      { pluginNamespace: "hone-cd1", rule: "no-explicit-any", reuses: "typescript-eslint" },
      { pluginNamespace: "hone-cd2", rule: "no-param-reassign", reuses: "eslint" },
      { pluginNamespace: "hone-cd3", rule: "own-rule", pluginModule: "plugin.ts" },
      { rule: 42 },
    ];

    const sources = mapPieceSettingsToReusedSources({ settings });

    expect(sources).toEqual(["typescript-eslint", "eslint"]);
  });

  it("names no package when no piece reuses a rule", () => {
    const settings = [{ pluginNamespace: "hone-cd3", rule: "own-rule", pluginModule: "plugin.ts" }];

    const sources = mapPieceSettingsToReusedSources({ settings });

    expect(sources).toEqual([]);
  });
});
