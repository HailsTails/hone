import { describe, expect, it } from "vitest";

import type { PieceSettings } from "../../domain/rule-set/authored-rule-set-types.ts";
import type { EngineId } from "../../domain/rule-set/identifier-types.ts";
import type { TypeNeed } from "../../domain/runner/type-need.ts";
import { mapPieceToTypeNeed } from "./piece-type-need.ts";

describe("mapPieceToTypeNeed", () => {
  it.each<{
    readonly mechanism: EngineId;
    readonly settings: PieceSettings;
    readonly typeNeed: TypeNeed;
  }>([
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
  ])("gives $typeNeed for $settings on $mechanism", ({ mechanism, settings, typeNeed }) => {
    const mapped = mapPieceToTypeNeed({ mechanism, settings });

    expect(mapped).toBe(typeNeed);
  });
});
