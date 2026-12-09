import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { ruleSetNameOf } from "../rule-set/rule-set-name-of.ts";
import { mapNameToChains, type PrincipleChain } from "./rule-chain.ts";
import type {
  Case,
  Check,
  Principle,
  Rule,
  Symptom,
  SymptomCatalogue,
} from "./symptom-catalogue.ts";

const ACME = { name: ruleSetNameOf("acme") };

const ONE_PLACE_DECIDES: Principle = { name: "one-place-decides", title: "One place decides" };

const NO_HIDDEN_EFFECTS: Principle = { name: "no-hidden-effects", title: "No hidden effects" };

const DOER_OR_ORCHESTRATOR: Rule = {
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const GUARD_FIRST: Rule = {
  name: "guard-first",
  title: "Guard first",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const DOES_ONE_JOB: Case = {
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [
    { kind: "principle", principle: ONE_PLACE_DECIDES },
    { kind: "rule", rule: DOER_OR_ORCHESTRATOR },
  ],
};

const CAUSES_AN_EFFECT: Case = {
  name: "causes-an-effect",
  title: "Causes an effect",
  standing: "accepted",
  owes: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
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

const HIDDEN_WRITE: Symptom = {
  ruleSet: ACME,
  name: "hidden-write",
  title: "Hidden write",
  seen: "A write no caller sees.",
  mayIndicate: [
    { case: CAUSES_AN_EFFECT, points: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }] },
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
  principles: [ONE_PLACE_DECIDES, NO_HIDDEN_EFFECTS],
  rules: [DOER_OR_ORCHESTRATOR, GUARD_FIRST],
  cases: [DOES_ONE_JOB, CAUSES_AN_EFFECT],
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

  it("gives a rule the cases that owe it and the symptoms that may indicate it", () => {
    const name = "doer-or-orchestrator";

    const chains = mapNameToChains({ catalogue: CATALOGUE, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "rule",
          rule: DOER_OR_ORCHESTRATOR,
          cases: [DOES_ONE_JOB],
          symptoms: [TANGLED_FUNCTION],
        },
      ],
    });
  });

  it("gives a rule no symptom points at empty lists", () => {
    const name = "guard-first";

    const chains = mapNameToChains({ catalogue: CATALOGUE, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [{ kind: "rule", rule: GUARD_FIRST, cases: [], symptoms: [] }],
    });
  });

  it("gives a case the symptoms that may indicate it", () => {
    const name = "causes-an-effect";

    const chains = mapNameToChains({ catalogue: CATALOGUE, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [{ kind: "case", case: CAUSES_AN_EFFECT, symptoms: [HIDDEN_WRITE] }],
    });
  });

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
      name: "no-hidden-effects",
      chain: {
        kind: "principle",
        principle: NO_HIDDEN_EFFECTS,
        rules: [],
        cases: [CAUSES_AN_EFFECT],
        symptoms: [HIDDEN_WRITE],
      },
    },
  ])(
    "gives the principle $name its rules, the cases that owe it and the symptoms that point at it",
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
