import { describe, expect, it } from "vitest";

import { readPieceModules } from "./piece-modules.ts";

describe("readPieceModules", () => {
  it("reads the module files a piece names, beside the rest of its settings", () => {
    const document = {
      version: 2,
      implementation: { symptom: "claimed-type", check: "cast-to-any" },
      moduleScope: "shared",
      settings: { module: "any-cast.ts", pluginModule: "any-cast.js", rule: "any-cast" },
    };

    const modules = readPieceModules({ document });

    expect(modules).toEqual({
      outcome: "ok",
      value: {
        version: 2,
        implementation: { symptom: "claimed-type", check: "cast-to-any" },
        moduleScope: "shared",
        settings: { module: "any-cast.ts", pluginModule: "any-cast.js", rule: "any-cast" },
      },
    });
  });

  it("keeps a piece that says no scope to its own folder", () => {
    const modules = readPieceModules({ document: { version: 2 } });

    expect(modules).toEqual({ outcome: "ok", value: { version: 2, moduleScope: "piece" } });
  });

  it("hands on the parser's own text for a module that is not written as text", () => {
    const document = { version: 2, settings: { module: 14 } };

    const modules = readPieceModules({ document });

    expect(modules).toEqual({
      outcome: "failed",
      error: {
        kind: "parser-text",
        parser: "zod",
        text: expect.stringMatching(/settings\.module/u),
      },
    });
  });
});
