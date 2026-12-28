import { assert, describe, expect, it } from "vitest";

import { createTeamRuleSet, TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import {
  mapCheckRuleToVersionOneRuleId,
  mapCheckToVersionOneNamespace,
  mapSpecifierToVersionOneNamespace,
} from "./version-one-plugins.ts";

describe("mapSpecifierToVersionOneNamespace", () => {
  it.each([
    {
      specifier: "@hailstails/hone/mechanisms/eslint/CD-10/cd10/cd10.eslint-plugin.js",
      namespace: "hone-cd10",
    },
    {
      specifier: "@hailstails/hone/mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js",
      namespace: "hone",
    },
    { specifier: "typescript-eslint", namespace: undefined },
  ])("gives $specifier the namespace $namespace", ({ specifier, namespace }) => {
    const found = mapSpecifierToVersionOneNamespace({ specifier });

    expect(found).toBe(namespace);
  });
});

describe("mapCheckToVersionOneNamespace", () => {
  it.each([
    { check: "untyped-value#implicit-any-let", namespace: "hone-cd1" },
    { check: "long-function#function-length", namespace: "hone-cd41" },
    { check: "authored-class-or-this#static-members-only", namespace: "hone" },
    { check: "wide-input#unread-parameter", namespace: undefined },
  ] as const)("gives $check the namespace $namespace", ({ check, namespace }) => {
    const found = mapCheckToVersionOneNamespace({ check });

    expect(found).toBe(namespace);
  });
});

describe("mapCheckRuleToVersionOneRuleId", () => {
  it.each([
    {
      check: "claimed-type#non-null-assertions",
      rule: "no-restricted-syntax",
      ruleId: "hone-cd2/no-restricted-syntax",
    },
    {
      check: "authored-class-or-this#class-keyword",
      rule: "no-class-authoring",
      ruleId: "hone/no-class-authoring",
    },
    { check: "wide-input#unread-parameter", rule: "unread-parameter", ruleId: undefined },
  ] as const)(
    "gives Hone's $check's rule $rule the version 1 rule id $ruleId",
    ({ check, rule, ruleId }) => {
      const found = mapCheckRuleToVersionOneRuleId({ ruleSet: TOOL_RULE_SET, check, rule });

      expect(found).toBe(ruleId);
    },
  );

  it("gives a team rule set's check that shares a built-in check's address no version 1 rule id", () => {
    const acme = createTeamRuleSet({ name: "acme" });
    assert(acme !== undefined);

    const found = mapCheckRuleToVersionOneRuleId({
      ruleSet: acme,
      check: "authored-class-or-this#class-keyword",
      rule: "no-class-authoring",
    });

    expect(found).toBeUndefined();
  });
});
