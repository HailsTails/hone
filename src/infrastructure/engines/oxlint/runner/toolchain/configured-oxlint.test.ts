import { describe, expect, it } from "vitest";

import { createOxlintBatches, readEffectiveChecks } from "./configured-oxlint.ts";

describe("createOxlintBatches", () => {
  it("splits Windows operands when path quoting would take the command over budget", () => {
    const addressed = { fileName: "a b.ts", source: "" };
    const sibling = { fileName: "ab.ts", source: "" };

    const batches = createOxlintBatches({
      sources: [addressed, sibling],
      budget: { kind: "windows", prefixUnits: 29_986 },
    });

    expect(batches).toEqual([
      { offset: 0, sources: [addressed] },
      { offset: 1, sources: [sibling] },
    ]);
  });
});

describe("readEffectiveChecks", () => {
  it("preserves selected override order and ignores unrelated rules and plugins", () => {
    const rule = "typescript/no-explicit-any";
    const applicableFiles = ["**/*.ts"];
    const exceptionFiles = ["./debt.ts"];

    const effective = readEffectiveChecks({
      ids: new Set([rule]),
      namespaces: new Set(["hone"]),
      config: {
        jsPlugins: [
          "./author-plugin.mjs",
          { name: "adopter", specifier: "adopter-plugin" },
          { name: "hone", specifier: "@hailstails/hone/check.js" },
        ],
        overrides: [
          { files: applicableFiles, rules: { [rule]: "error", "no-undef": "warn" } },
          { files: applicableFiles, rules: { "no-unused-vars": "warn" } },
          { files: exceptionFiles, rules: { [rule]: "off" } },
        ],
      },
    });

    expect(effective).toEqual({
      plugins: [{ name: "hone", specifier: "@hailstails/hone/check.js" }],
      overrides: [
        { files: applicableFiles, rules: { [rule]: "error" } },
        { files: exceptionFiles, rules: { [rule]: "off" } },
      ],
    });
  });
});
