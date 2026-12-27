import { describe, expect, it } from "vitest";

import type { Chain } from "../domain/language-layer/rule-chain.ts";
import { createRuleContent } from "../domain/language-layer/rule-content.ts";
import type {
  Case,
  Check,
  Principle,
  Rule,
  Symptom,
} from "../domain/language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/rule-set-facts.ts";
import { mapRuleChainsToPublishedChains } from "./published-chains.ts";

const ONE_PLACE_DECIDES: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "one-place-decides",
  title: "One place decides",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const DOES_ONE_JOB: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [{ kind: "rule", rule: DOER_OR_ORCHESTRATOR }],
};

const TANGLED_FUNCTION: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "tangled-function",
  title: "Tangled function",
  seen: "A function that decides and calls.",
  mayIndicate: [{ case: DOES_ONE_JOB, points: [{ kind: "rule", rule: DOER_OR_ORCHESTRATOR }] }],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const BRANCH_COUNT: Check = {
  name: "branch-count",
  symptom: { ruleSet: TOOL_RULE_SET, name: "tangled-function" },
  page: "tangled-function/branch-count.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }],
};

const CONTENT = createRuleContent({
  catalogues: [
    {
      ruleSet: TOOL_RULE_SET,
      catalogue: {
        principles: [ONE_PLACE_DECIDES],
        rules: [DOER_OR_ORCHESTRATOR],
        cases: [DOES_ONE_JOB],
        recipes: [],
        recordKinds: [],
        symptoms: [TANGLED_FUNCTION],
        reviewOnlyChecks: [],
        checks: [BRANCH_COUNT],
        namedBans: [],
      },
    },
  ],
});

const TANGLED_LINKS = {
  symptom: { ruleSet: TOOL_RULE_SET, name: "tangled-function" },
  indications: [],
  recipes: [],
};

describe("mapRuleChainsToPublishedChains", () => {
  it("gives each chain the held check, symptom, rule, case and principle its addresses name", () => {
    const chains: readonly Chain[] = [
      {
        kind: "check",
        check: { name: "branch-count", symptom: TANGLED_LINKS.symptom },
        symptom: TANGLED_LINKS,
      },
      {
        kind: "symptom",
        symptom: TANGLED_LINKS,
        checks: [{ name: "branch-count", symptom: TANGLED_LINKS.symptom }],
      },
      {
        kind: "rule",
        rule: { ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" },
        principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides" },
        cases: [{ ruleSet: TOOL_RULE_SET, name: "does-one-job" }],
        symptoms: [TANGLED_LINKS.symptom],
      },
      {
        kind: "case",
        case: { ruleSet: TOOL_RULE_SET, name: "does-one-job" },
        owes: [{ kind: "rule", ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" }],
        symptoms: [TANGLED_LINKS.symptom],
      },
      {
        kind: "principle",
        principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides" },
        rules: [{ ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" }],
        cases: [{ ruleSet: TOOL_RULE_SET, name: "does-one-job" }],
        symptoms: [TANGLED_LINKS.symptom],
      },
    ];

    const published = mapRuleChainsToPublishedChains({ content: CONTENT, chains });

    expect(published).toEqual([
      { kind: "check", check: BRANCH_COUNT, symptom: TANGLED_FUNCTION },
      { kind: "symptom", symptom: TANGLED_FUNCTION, checks: [BRANCH_COUNT] },
      {
        kind: "rule",
        rule: DOER_OR_ORCHESTRATOR,
        cases: [DOES_ONE_JOB],
        symptoms: [TANGLED_FUNCTION],
      },
      { kind: "case", case: DOES_ONE_JOB, symptoms: [TANGLED_FUNCTION] },
      {
        kind: "principle",
        principle: ONE_PLACE_DECIDES,
        rules: [DOER_OR_ORCHESTRATOR],
        cases: [DOES_ONE_JOB],
        symptoms: [TANGLED_FUNCTION],
      },
    ]);
  });

  it("drops a chain whose own item is not held, and each listed address that is not held", () => {
    const unheld = { ruleSet: TOOL_RULE_SET, name: "guard-first" };
    const chains: readonly Chain[] = [
      {
        kind: "check",
        check: { name: "loops", symptom: TANGLED_LINKS.symptom },
        symptom: TANGLED_LINKS,
      },
      { kind: "case", case: unheld, owes: [], symptoms: [] },
      {
        kind: "principle",
        principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides" },
        rules: [unheld, { ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" }],
        cases: [unheld],
        symptoms: [unheld],
      },
    ];

    const published = mapRuleChainsToPublishedChains({ content: CONTENT, chains });

    expect(published).toEqual([
      {
        kind: "principle",
        principle: ONE_PLACE_DECIDES,
        rules: [DOER_OR_ORCHESTRATOR],
        cases: [],
        symptoms: [],
      },
    ]);
  });
});
