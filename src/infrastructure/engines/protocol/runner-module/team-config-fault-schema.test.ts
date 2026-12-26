import { describe, expect, it } from "vitest";

import { teamConfigFaultSchema } from "./team-config-fault-schema.ts";

describe("teamConfigFaultSchema", () => {
  it.each([
    { kind: "parser-text", parser: "eslint", text: "Unexpected token" },
    { kind: "root-config-missing", settingsFile: "hone.config.json" },
    { kind: "file-config-missing", projectionFile: "hone.eslint.ts", file: "src/a.ts" },
    {
      kind: "file-config-unlocated",
      thrown: { kind: "parser-text", parser: "eslint", text: "boom" },
      file: "src/a.ts",
    },
    {
      kind: "file-config-unloadable",
      configFile: "/above/eslint.config.mjs",
      thrown: { kind: "parser-text", parser: "eslint", text: "boom" },
      file: "src/a.ts",
    },
    {
      kind: "folder-config-unloadable",
      file: "fixtures/bad/b.ts",
      configFile: "fixtures/bad/eslint.config.mjs",
      thrown: { kind: "parser-text", parser: "eslint", text: "boom" },
      folder: "fixtures/bad",
      settingsFile: "hone.config.json",
    },
  ])("reads a team config fault of $kind back with its data", (fault) => {
    const parsed = teamConfigFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });

  it("refuses a throw in another parser's words", () => {
    const fault = {
      kind: "file-config-unlocated",
      file: "src/a.ts",
      thrown: { kind: "parser-text", parser: "json", text: "boom" },
    };

    const parsed = teamConfigFaultSchema.safeParse(fault);

    expect(parsed.success).toBe(false);
  });
});
