import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { ruleSetNameOf } from "../rule-set/rule-set-name-of.ts";
import {
  type CaseChain,
  mapNameToChains,
  type PrincipleChain,
  type RuleChain,
} from "./rule-chain.ts";
import type {
  Case,
  Check,
  Principle,
  Rule,
  Symptom,
  SymptomCatalogue,
} from "./symptom-catalogue.ts";

const ACME = { name: ruleSetNameOf("acme") };

const ONE_PLACE_DECIDES: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "one-place-decides",
  title: "One place decides",
};

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: ACME,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const GUARD_FIRST: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "guard-first",
  title: "Guard first",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const TEAM_DOER_OR_ORCHESTRATOR: Rule = {
  ...DOER_OR_ORCHESTRATOR,
  ruleSet: ACME,
  principle: NO_HIDDEN_EFFECTS,
};

const DOES_ONE_JOB: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [
    { kind: "principle", principle: ONE_PLACE_DECIDES },
    { kind: "rule", rule: DOER_OR_ORCHESTRATOR },
  ],
};

const CAUSES_AN_EFFECT: Case = {
  ruleSet: ACME,
  name: "causes-an-effect",
  title: "Causes an effect",
  standing: "accepted",
  owes: [
    { kind: "principle", principle: NO_HIDDEN_EFFECTS },
    { kind: "rule", rule: TEAM_DOER_OR_ORCHESTRATOR },
  ],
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

const TEAM_ONE_PLACE_DECIDES: Principle = { ...ONE_PLACE_DECIDES, ruleSet: ACME };

const TEAM_GUARD_FIRST: Rule = { ...GUARD_FIRST, ruleSet: ACME, principle: TEAM_ONE_PLACE_DECIDES };

const TEAM_DOES_ONE_JOB: Case = {
  ...DOES_ONE_JOB,
  ruleSet: ACME,
  owes: [{ kind: "principle", principle: TEAM_ONE_PLACE_DECIDES }],
};

const HIDDEN_WRITE: Symptom = {
  ruleSet: ACME,
  name: "hidden-write",
  title: "Hidden write",
  seen: "A write no caller sees.",
  mayIndicate: [
    {
      case: CAUSES_AN_EFFECT,
      points: [
        { kind: "principle", principle: NO_HIDDEN_EFFECTS },
        { kind: "rule", rule: TEAM_DOER_OR_ORCHESTRATOR },
      ],
    },
    {
      case: TEAM_DOES_ONE_JOB,
      points: [{ kind: "principle", principle: TEAM_ONE_PLACE_DECIDES }],
    },
  ],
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

const FILE_WRITES: Check = {
  name: "file-writes",
  symptom: { ruleSet: ACME, name: "hidden-write" },
  page: "hidden-write/file-writes.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "eslint" }],
};

const CATALOGUE: SymptomCatalogue = {
  principles: [ONE_PLACE_DECIDES, NO_HIDDEN_EFFECTS, TEAM_ONE_PLACE_DECIDES],
  rules: [DOER_OR_ORCHESTRATOR, GUARD_FIRST, TEAM_DOER_OR_ORCHESTRATOR, TEAM_GUARD_FIRST],
  cases: [DOES_ONE_JOB, CAUSES_AN_EFFECT, TEAM_DOES_ONE_JOB],
  recipes: [],
  recordKinds: [],
  symptoms: [TANGLED_FUNCTION, HIDDEN_WRITE],
  clauses: [],
  checks: [BRANCH_COUNT, FILE_WRITES],
  namedBans: [],
};

describe("mapNameToChains", () => {
  it("gives a check address its check and the symptom it sees", () => {
    const name = "tangled-function#branch-count";

    const chains = mapNameToChains({ catalogue: CATALOGUE, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [{ kind: "check", check: BRANCH_COUNT, symptom: TANGLED_FUNCTION }],
    });
  });

  it("gives a team check its rule set's symptom when named with the rule set", () => {
    const name = "acme/hidden-write#file-writes";

    const chains = mapNameToChains({ catalogue: CATALOGUE, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [{ kind: "check", check: FILE_WRITES, symptom: HIDDEN_WRITE }],
    });
  });

  it("gives a symptom its checks", () => {
    const name = "tangled-function";

    const chains = mapNameToChains({ catalogue: CATALOGUE, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [{ kind: "symptom", symptom: TANGLED_FUNCTION, checks: [BRANCH_COUNT] }],
    });
  });

  it.each<{ readonly name: string; readonly chain: RuleChain }>([
    {
      name: "doer-or-orchestrator",
      chain: {
        kind: "rule",
        rule: DOER_OR_ORCHESTRATOR,
        cases: [DOES_ONE_JOB],
        symptoms: [TANGLED_FUNCTION],
      },
    },
    {
      name: "acme/doer-or-orchestrator",
      chain: {
        kind: "rule",
        rule: TEAM_DOER_OR_ORCHESTRATOR,
        cases: [CAUSES_AN_EFFECT],
        symptoms: [HIDDEN_WRITE],
      },
    },
  ])(
    "gives the rule $name, apart from any of the same name another rule set owns, the cases that owe it and the symptoms that may indicate it",
    ({ name, chain }) => {
      const chains = mapNameToChains({ catalogue: CATALOGUE, name });

      expect(chains).toEqual({ outcome: "ok", value: [chain] });
    },
  );

  it("gives a rule no symptom points at empty lists", () => {
    const name = "guard-first";

    const chains = mapNameToChains({ catalogue: CATALOGUE, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [{ kind: "rule", rule: GUARD_FIRST, cases: [], symptoms: [] }],
    });
  });

  it.each<{ readonly name: string; readonly chain: CaseChain }>([
    {
      name: "does-one-job",
      chain: { kind: "case", case: DOES_ONE_JOB, symptoms: [TANGLED_FUNCTION] },
    },
    {
      name: "acme/does-one-job",
      chain: { kind: "case", case: TEAM_DOES_ONE_JOB, symptoms: [HIDDEN_WRITE] },
    },
    {
      name: "acme/causes-an-effect",
      chain: { kind: "case", case: CAUSES_AN_EFFECT, symptoms: [HIDDEN_WRITE] },
    },
  ])(
    "gives the case $name, apart from any of the same name another rule set owns, the symptoms that may indicate it",
    ({ name, chain }) => {
      const chains = mapNameToChains({ catalogue: CATALOGUE, name });

      expect(chains).toEqual({ outcome: "ok", value: [chain] });
    },
  );

  it.each<{ readonly name: string; readonly chain: PrincipleChain }>([
    {
      name: "one-place-decides",
      chain: {
        kind: "principle",
        principle: ONE_PLACE_DECIDES,
        rules: [DOER_OR_ORCHESTRATOR, GUARD_FIRST],
        cases: [DOES_ONE_JOB],
        symptoms: [],
      },
    },
    {
      name: "acme/one-place-decides",
      chain: {
        kind: "principle",
        principle: TEAM_ONE_PLACE_DECIDES,
        rules: [TEAM_GUARD_FIRST],
        cases: [TEAM_DOES_ONE_JOB],
        symptoms: [HIDDEN_WRITE],
      },
    },
    {
      name: "acme/no-hidden-effects",
      chain: {
        kind: "principle",
        principle: NO_HIDDEN_EFFECTS,
        rules: [TEAM_DOER_OR_ORCHESTRATOR],
        cases: [CAUSES_AN_EFFECT],
        symptoms: [HIDDEN_WRITE],
      },
    },
  ])(
    "gives the principle $name, apart from any of the same name another rule set owns, its rules, the cases that owe it and the symptoms that point at it",
    ({ name, chain }) => {
      const chains = mapNameToChains({ catalogue: CATALOGUE, name });

      expect(chains).toEqual({ outcome: "ok", value: [chain] });
    },
  );

  it("names the closest held names, nearest first, for a name it does not hold", () => {
    const name = "guard-frst";

    const chains = mapNameToChains({ catalogue: CATALOGUE, name });

    expect(chains).toEqual({
      outcome: "failed",
      error: { kind: "chain-unheld", name: "guard-frst", closest: ["guard-first"] },
    });
  });

  it("names every held name that contains the given text first", () => {
    const name = "tangled";

    const chains = mapNameToChains({ catalogue: CATALOGUE, name });

    expect(chains).toEqual({
      outcome: "failed",
      error: {
        kind: "chain-unheld",
        name: "tangled",
        closest: ["tangled-function", "tangled-function#branch-count"],
      },
    });
  });
});
