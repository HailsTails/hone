import { assert, describe, expect, it } from "vitest";

import type { Engine } from "../../../../../domain/language-layer/symptom-catalogue.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import {
  CHECKS_PLUGIN_NAMESPACE,
  checkOfRuleId,
  checkRuleIdOf,
  checkRuleNameOf,
  createEslintRunChecks,
  eslintRuleIdsOf,
  type PluginCheck,
  mapCheckToEslintRun,
} from "./check-rule-id.ts";

const WALKER: Engine = { name: "walker" };

const ESLINT: Engine = { name: "eslint" };

const LOOP_KEYWORD_LOOPS: PluginCheck = {
  name: "loops",
  symptom: { ruleSet: "hone", name: "loop-keyword", title: "Loop keyword" },
  engines: [WALKER, ESLINT],
};

const SETTINGS_CHECKS: readonly PluginCheck[] = [
  LOOP_KEYWORD_LOOPS,
  {
    name: "test-body",
    symptom: { ruleSet: "hone", name: "loop-keyword", title: "Loop keyword" },
    engines: [WALKER],
  },
  {
    name: "test-body",
    symptom: { ruleSet: "hone", name: "rebinding", title: "Rebinding" },
    engines: [WALKER],
  },
];

const PLUGIN_CHECKS: readonly PluginCheck[] = [
  {
    name: "skipped-tests",
    symptom: { ruleSet: "hone", name: "test-switched-off", title: "Test switched off" },
    engines: [ESLINT],
  },
  {
    name: "non-null-assertions",
    symptom: { ruleSet: "hone", name: "claimed-type", title: "Claimed type" },
    engines: [ESLINT],
  },
  {
    name: "parameter-count",
    symptom: { ruleSet: "hone", name: "positional-parameters", title: "Positional parameters" },
    engines: [ESLINT],
  },
  {
    name: "test-body",
    symptom: { ruleSet: "hone", name: "rebinding", title: "Rebinding" },
    engines: [WALKER],
  },
];

describe("checkRuleIdOf", () => {
  it("names a check's rule hone/<symptom>#<check>", () => {
    const ruleId = checkRuleIdOf({ check: LOOP_KEYWORD_LOOPS });

    expect(ruleId).toBe("hone/loop-keyword#loops");
  });
});

describe("checkRuleNameOf", () => {
  it("names a check's rule inside the plugin by the check's address", () => {
    const ruleName = checkRuleNameOf({ check: LOOP_KEYWORD_LOOPS });

    expect(ruleName).toBe("loop-keyword#loops");
  });
});

describe("mapCheckToEslintRun", () => {
  it("says a check one of whose engines is ESLint runs on ESLint", () => {
    const run = mapCheckToEslintRun({ check: LOOP_KEYWORD_LOOPS });

    expect(run).toBe("eslint");
  });

  it("says a check only the walker runs runs elsewhere", () => {
    const run = mapCheckToEslintRun({ check: { engines: [{ name: "walker" }] } });

    expect(run).toBe("elsewhere");
  });
});

describe("createEslintRunChecks", () => {
  it("holds each check ESLint runs under its qualified address, and no check only the walker runs", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const acmeLoops: PluginCheck = {
      name: "loops",
      symptom: { ruleSet: { name: acme.value }, name: "loop-keyword", title: "Loop keyword" },
      engines: [ESLINT],
    };

    const checks = createEslintRunChecks({ checks: [...SETTINGS_CHECKS, acmeLoops] });
    const hone = checks.get("loop-keyword#loops");
    const team = checks.get("acme/loop-keyword#loops");
    const walkerOnly = checks.get("loop-keyword#test-body");

    expect({ hone, team, walkerOnly, size: checks.size }).toEqual({
      hone: LOOP_KEYWORD_LOOPS,
      team: acmeLoops,
      walkerOnly: undefined,
      size: 2,
    });
  });
});

describe("CHECKS_PLUGIN_NAMESPACE", () => {
  it("is hone", () => {
    expect(CHECKS_PLUGIN_NAMESPACE).toBe("hone");
  });
});

describe("checkOfRuleId", () => {
  it("resolves a rule id to the ESLint check at its address", () => {
    const found = checkOfRuleId({ checks: SETTINGS_CHECKS, ruleId: "hone/loop-keyword#loops" });

    expect(found).toEqual({ found: "check", check: LOOP_KEYWORD_LOOPS });
  });

  it.each<{ readonly name: string; readonly ruleId: string }>([
    { name: "a check no ESLint engine runs", ruleId: "hone/rebinding#test-body" },
    { name: "an address the catalogue does not hold", ruleId: "hone/loop-keyword#nowhere" },
    { name: "another plugin's rule", ruleId: "hone-cd15/loop-keyword#loops" },
    { name: "a rule id that splits the address with a slash", ruleId: "hone/loop-keyword/loops" },
    { name: "a rule id with no check", ruleId: "hone/loop-keyword" },
  ])("resolves $name to none", ({ ruleId }) => {
    const found = checkOfRuleId({ checks: SETTINGS_CHECKS, ruleId });

    expect(found).toEqual({ found: "none" });
  });
});

describe("eslintRuleIdsOf", () => {
  it("names the rule of every check on ESLint, in catalogue order", () => {
    const ruleIds = eslintRuleIdsOf({ checks: PLUGIN_CHECKS });

    expect(ruleIds).toEqual([
      "hone/test-switched-off#skipped-tests",
      "hone/claimed-type#non-null-assertions",
      "hone/positional-parameters#parameter-count",
    ]);
  });
});
