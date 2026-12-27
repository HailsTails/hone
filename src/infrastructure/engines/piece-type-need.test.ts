import { describe, expect, it } from "vitest";

import { mapPieceToTypeNeed } from "./piece-type-need.ts";

describe("mapPieceToTypeNeed", () => {
  it.each([
    {
      engine: "oxlint",
      settings: { rule: "typescript/no-floating-promises" },
      typeNeed: "needs-types",
    },
    {
      engine: "oxlint",
      settings: { rule: "typescript/no-explicit-any" },
      typeNeed: "needs-no-types",
    },
    {
      engine: "oxlint",
      settings: { rule: "no-test-only", module: "plugin.ts", pluginNamespace: "hone-tests" },
      typeNeed: "needs-no-types",
    },
    {
      engine: "walker",
      settings: { module: "check.ts", types: "read" },
      typeNeed: "needs-types",
    },
    { engine: "walker", settings: { module: "check.ts" }, typeNeed: "needs-no-types" },
    { engine: "oxlint", settings: { module: "check.ts" }, typeNeed: "needs-no-types" },
    {
      engine: "eslint",
      settings: { rule: "typescript/no-floating-promises" },
      typeNeed: "needs-no-types",
    },
  ] as const)("gives $typeNeed for $settings on $engine", ({ engine, settings, typeNeed }) => {
    const mapped = mapPieceToTypeNeed({ engine, settings });

    expect(mapped).toBe(typeNeed);
  });
});
