import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../rule-set/rule-set-facts.ts";
import {
  createContentInEffect,
  createRuleSetsInEffect,
  createToolRuleSetInEffect,
  type RuleSetCatalogue,
} from "./rule-sets-in-effect.ts";
import type { Check, SymptomCatalogue } from "./symptom-catalogue.ts";

const EMPTY_CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  symptoms: [],
  checks: [],
  recipes: [],
  cases: [],
  recordKinds: [],
  reviewOnlyChecks: [],
  namedBans: [],
};

const HONE_LOOPS: Check = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }],
};

const HONE_CATALOGUE: SymptomCatalogue = { ...EMPTY_CATALOGUE, checks: [HONE_LOOPS] };

describe("createContentInEffect", () => {
  it("gives Hone's content, then a team's, under each one's own rule set", () => {
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const acme = { name: name.value };
    const teamLoops: Check = {
      ...HONE_LOOPS,
      symptom: { ruleSet: acme, name: "loop-keyword" },
    };

    const content = createContentInEffect({
      tool: HONE_CATALOGUE,
      teams: [{ ruleSet: acme, catalogue: { ...EMPTY_CATALOGUE, checks: [teamLoops] } }],
    });

    expect(content.checks).toEqual([HONE_LOOPS, teamLoops]);
  });
});

describe("createToolRuleSetInEffect", () => {
  it("gives the content of Hone's catalogue alone", () => {
    const ruleSets = createToolRuleSetInEffect({ tool: HONE_CATALOGUE });

    expect({
      checks: ruleSets.checks,
      symptoms: ruleSets.symptoms,
      namedBans: ruleSets.namedBans,
    }).toEqual({
      checks: HONE_CATALOGUE.checks,
      symptoms: HONE_CATALOGUE.symptoms,
      namedBans: HONE_CATALOGUE.namedBans,
    });
  });
});

describe("createRuleSetsInEffect", () => {
  it("gives Hone's content once, then each team's, when Hone is listed after a team", () => {
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const teamLoops: Check = {
      ...HONE_LOOPS,
      name: "team-loops",
      symptom: { ruleSet: { name: name.value }, name: "loop-keyword" },
    };
    const listed: readonly RuleSetCatalogue[] = [
      {
        ruleSet: { name: name.value },
        catalogue: { ...EMPTY_CATALOGUE, checks: [teamLoops] },
      },
      { ruleSet: TOOL_RULE_SET, catalogue: HONE_CATALOGUE },
    ];

    const ruleSets = createRuleSetsInEffect({ tool: HONE_CATALOGUE, listed });

    assert(ruleSets.outcome === "ok");
    expect(ruleSets.value.checks).toEqual([HONE_LOOPS, teamLoops]);
  });

  it("gives Hone's content when only a team is listed", () => {
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const listed: readonly RuleSetCatalogue[] = [
      { ruleSet: { name: name.value }, catalogue: EMPTY_CATALOGUE },
    ];

    const ruleSets = createRuleSetsInEffect({ tool: HONE_CATALOGUE, listed });

    assert(ruleSets.outcome === "ok");
    expect({
      checks: ruleSets.value.checks,
      symptoms: ruleSets.value.symptoms,
      namedBans: ruleSets.value.namedBans,
    }).toEqual({
      checks: HONE_CATALOGUE.checks,
      symptoms: HONE_CATALOGUE.symptoms,
      namedBans: HONE_CATALOGUE.namedBans,
    });
  });

  it("refuses two listed rule sets that hold a check at the same address, in the order listed", () => {
    const acme = createRuleSetName("acme");
    const zenith = createRuleSetName("zenith");
    assert(acme.outcome === "ok");
    assert(zenith.outcome === "ok");
    const zenithLoops: Check = {
      ...HONE_LOOPS,
      name: "team-loops",
      symptom: { ruleSet: { name: zenith.value }, name: "loop-keyword" },
    };
    const acmeLoops: Check = {
      ...HONE_LOOPS,
      name: "team-loops",
      symptom: { ruleSet: { name: acme.value }, name: "loop-keyword" },
    };
    const listed: readonly RuleSetCatalogue[] = [
      { ruleSet: TOOL_RULE_SET, catalogue: HONE_CATALOGUE },
      {
        ruleSet: { name: zenith.value },
        catalogue: { ...EMPTY_CATALOGUE, checks: [zenithLoops] },
      },
      { ruleSet: { name: acme.value }, catalogue: { ...EMPTY_CATALOGUE, checks: [acmeLoops] } },
    ];

    const ruleSets = createRuleSetsInEffect({ tool: HONE_CATALOGUE, listed });

    expect(ruleSets).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-sets-share-a-check",
        check: "loop-keyword#team-loops",
        ruleSets: ["zenith", "acme"],
      },
    });
  });

  it("refuses a shared check that is the second check its rule set holds", () => {
    const acme = createRuleSetName("acme");
    const zenith = createRuleSetName("zenith");
    assert(acme.outcome === "ok");
    assert(zenith.outcome === "ok");
    const zenithLoops: Check = {
      ...HONE_LOOPS,
      name: "team-loops",
      symptom: { ruleSet: { name: zenith.value }, name: "loop-keyword" },
    };
    const acmeLoops: Check = {
      ...HONE_LOOPS,
      name: "team-loops",
      symptom: { ruleSet: { name: acme.value }, name: "loop-keyword" },
    };
    const acmeBodies: Check = { ...acmeLoops, name: "team-bodies" };
    const listed: readonly RuleSetCatalogue[] = [
      {
        ruleSet: { name: acme.value },
        catalogue: { ...EMPTY_CATALOGUE, checks: [acmeBodies, acmeLoops] },
      },
      {
        ruleSet: { name: zenith.value },
        catalogue: { ...EMPTY_CATALOGUE, checks: [zenithLoops] },
      },
    ];

    const ruleSets = createRuleSetsInEffect({ tool: HONE_CATALOGUE, listed });

    expect(ruleSets).toEqual({
      outcome: "failed",
      error: {
        kind: "rule-sets-share-a-check",
        check: "loop-keyword#team-loops",
        ruleSets: ["acme", "zenith"],
      },
    });
  });
});
