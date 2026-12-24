import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import type { SelectedOxlintRule } from "../selected-rule.ts";
import { createTypeReach } from "./type-reach.ts";

const TYPED: SelectedOxlintRule = {
  kind: "typed",
  id: "typescript/no-unsafe-assignment",
  options: [],
};

const NATIVE: SelectedOxlintRule = {
  kind: "native",
  id: "typescript/no-explicit-any",
  options: [],
};

describe("createTypeReach", () => {
  it.each([
    { at: "an authored file", rule: TYPED, file: "src/a.ts", reach: "reads-types" },
    { at: "a declared generated file", rule: TYPED, file: "src/gen/a.ts", reach: "generated" },
    { at: "any file", rule: NATIVE, file: "src/gen/a.ts", reach: "reads-no-types" },
  ] as const)("gives $reach for a $rule.kind rule at $at", ({ rule, file, reach }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const path = createRepoPath(file);
    assert(path.outcome === "ok");
    const entry = {
      rule,
      binding: bindCheck({
        ruleSet: TOOL_RULE_SET,
        engine: "oxlint",
        address: "untyped-value#assigned-any",
        anchor: { kind: "keyword", keyword: "any" },
        pieceRoot: "/install/assigned-any",
        settings: {},
        settingValues: {},
        edition: firstEdition.value,
        conventions: ["generated"],
      }),
    };
    const mapPairToTypeReach = createTypeReach({
      rules: [entry],
      generated: [{ files: ["src/gen/**"], outsideParty: "a code generator" }],
    });

    const found = mapPairToTypeReach({ entry, file: path.value });

    expect(found).toBe(reach);
  });
});
