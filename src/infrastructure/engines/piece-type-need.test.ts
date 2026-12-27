import { describe, expect, it } from "vitest";

import { mapPieceToTypeNeed } from "./piece-type-need.ts";

describe("mapPieceToTypeNeed", () => {
  it.each([
    {
      mechanism: "oxlint",
      settings: { rule: "typescript/no-floating-promises" },
      typeNeed: "needs-types",
    },
    {
      mechanism: "oxlint",
      settings: { rule: "typescript/no-explicit-any" },
      typeNeed: "needs-no-types",
    },
    {
      mechanism: "oxlint",
      settings: { rule: "no-test-only", module: "plugin.ts", pluginNamespace: "hone-tests" },
      typeNeed: "needs-no-types",
    },
    {
      mechanism: "walker",
      settings: { module: "check.ts", types: "read" },
      typeNeed: "needs-types",
    },
    { mechanism: "walker", settings: { module: "check.ts" }, typeNeed: "needs-no-types" },
    { mechanism: "oxlint", settings: { module: "check.ts" }, typeNeed: "needs-no-types" },
    {
      mechanism: "eslint",
      settings: { rule: "typescript/no-floating-promises" },
      typeNeed: "needs-no-types",
    },
  ] as const)(
    "gives $typeNeed for $settings on $mechanism",
    ({ mechanism, settings, typeNeed }) => {
      const mapped = mapPieceToTypeNeed({ mechanism, settings });

      expect(mapped).toBe(typeNeed);
    },
  );
});
