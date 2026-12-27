import { describe, expect, it } from "vitest";

import { mapPieceToBuiltText } from "./built-piece-text.ts";

describe("mapPieceToBuiltText", () => {
  it("names the built module for each module setting, and leaves every other field as it was", () => {
    const text = mapPieceToBuiltText({
      document: {
        version: 2,
        module: "outside.ts",
        settings: { pluginModule: "switches.ts", rule: "focused.ts" },
      },
      mapModuleToBuilt: ({ path }) => `built/${path}`,
    });

    expect(text).toBe(
      '{\n  "version": 2,\n  "module": "outside.ts",\n  "settings": {\n    "pluginModule": "built/switches.ts",\n    "rule": "focused.ts"\n  }\n}\n',
    );
  });

  it("writes a piece without settings as it is", () => {
    const text = mapPieceToBuiltText({
      document: { version: 2 },
      mapModuleToBuilt: ({ path }) => `built/${path}`,
    });

    expect(text).toBe('{\n  "version": 2\n}\n');
  });
});
