import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../rule-set/identifier-types.ts";
import { TOOL_RULE_SET } from "../rule-set/rule-set-facts.ts";
import { mapNameToChains } from "./rule-chain.ts";
import { createRuleContent } from "./rule-content.ts";
import type {
  Case,
  Check,
  Principle,
  Rule,
  Symptom,
  SymptomCatalogue,
} from "./symptom-catalogue.ts";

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

const GUARD_FIRST: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "guard-first",
  title: "Guard first",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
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

const createTeamRules = (name: RuleSetName) => {
  const acme = { name };

  const noHiddenEffects: Principle = {
    ruleSet: acme,
    name: "no-hidden-effects",
    title: "No hidden effects",
  };

  const teamDoerOrOrchestrator: Rule = {
    ...DOER_OR_ORCHESTRATOR,
    ruleSet: acme,
    principle: noHiddenEffects,
  };

  const causesAnEffect: Case = {
    ruleSet: acme,
    name: "causes-an-effect",
    title: "Causes an effect",
    standing: "accepted",
    owes: [
      { kind: "principle", principle: noHiddenEffects },
      { kind: "rule", rule: teamDoerOrOrchestrator },
    ],
  };

  const teamOnePlaceDecides: Principle = { ...ONE_PLACE_DECIDES, ruleSet: acme };

  const teamGuardFirst: Rule = { ...GUARD_FIRST, ruleSet: acme, principle: teamOnePlaceDecides };

  const teamDoesOneJob: Case = {
    ...DOES_ONE_JOB,
    ruleSet: acme,
    owes: [{ kind: "principle", principle: teamOnePlaceDecides }],
  };

  return {
    acme,
    noHiddenEffects,
    teamDoerOrOrchestrator,
    causesAnEffect,
    teamOnePlaceDecides,
    teamGuardFirst,
    teamDoesOneJob,
  };
};

const createTeamFixtures = (name: RuleSetName) => {
  const rules = createTeamRules(name);

  const hiddenWrite: Symptom = {
    ruleSet: rules.acme,
    name: "hidden-write",
    title: "Hidden write",
    seen: "A write no caller sees.",
    mayIndicate: [
      {
        case: rules.causesAnEffect,
        points: [
          { kind: "principle", principle: rules.noHiddenEffects },
          { kind: "rule", rule: rules.teamDoerOrOrchestrator },
        ],
      },
      {
        case: rules.teamDoesOneJob,
        points: [{ kind: "principle", principle: rules.teamOnePlaceDecides }],
      },
    ],
    breachUsuallySits: "in the unit",
    recipes: [],
    correctUses: [],
  };

  const fileWrites: Check = {
    name: "file-writes",
    symptom: { ruleSet: rules.acme, name: "hidden-write" },
    page: "hidden-write/file-writes.md",
    forms: [],
    findingSpecifics: [],
    engines: [{ name: "eslint" }],
  };

  return { ...rules, hiddenWrite, fileWrites };
};

const createTeamContent = (name: RuleSetName) => {
  const rules = createTeamFixtures(name);

  const tool: SymptomCatalogue = {
    principles: [ONE_PLACE_DECIDES],
    rules: [DOER_OR_ORCHESTRATOR, GUARD_FIRST],
    cases: [DOES_ONE_JOB],
    recipes: [],
    recordKinds: [],
    symptoms: [TANGLED_FUNCTION],
    reviewOnlyChecks: [],
    checks: [BRANCH_COUNT],
    namedBans: [],
  };

  const team: SymptomCatalogue = {
    principles: [rules.noHiddenEffects, rules.teamOnePlaceDecides],
    rules: [rules.teamDoerOrOrchestrator, rules.teamGuardFirst],
    cases: [rules.causesAnEffect, rules.teamDoesOneJob],
    recipes: [],
    recordKinds: [],
    symptoms: [rules.hiddenWrite],
    reviewOnlyChecks: [],
    checks: [rules.fileWrites],
    namedBans: [],
  };

  const content = createRuleContent({
    catalogues: [
      { ruleSet: TOOL_RULE_SET, catalogue: tool },
      { ruleSet: rules.acme, catalogue: team },
    ],
  });

  return { ...rules, tool, team, content };
};

const TANGLED_FUNCTION_LINKS = {
  symptom: { ruleSet: TOOL_RULE_SET, name: "tangled-function" },
  indications: [
    {
      case: { ruleSet: TOOL_RULE_SET, name: "does-one-job" },
      points: [{ kind: "rule", ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" }],
    },
  ],
  recipes: [],
};

const BRANCH_COUNT_ADDRESS = {
  name: "branch-count",
  symptom: { ruleSet: TOOL_RULE_SET, name: "tangled-function" },
};

describe("mapNameToChains", () => {
  it("gives a check address its check and the symptom it sees", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "tangled-function#branch-count";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [{ kind: "check", check: BRANCH_COUNT_ADDRESS, symptom: TANGLED_FUNCTION_LINKS }],
    });
  });

  it("gives a team check its rule set's symptom when named with the rule set", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "acme/hidden-write#file-writes";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "check",
          check: { name: "file-writes", symptom: { ruleSet: team.acme, name: "hidden-write" } },
          symptom: {
            symptom: { ruleSet: team.acme, name: "hidden-write" },
            indications: [
              {
                case: { ruleSet: team.acme, name: "causes-an-effect" },
                points: [
                  { kind: "principle", ruleSet: team.acme, name: "no-hidden-effects" },
                  { kind: "rule", ruleSet: team.acme, name: "doer-or-orchestrator" },
                ],
              },
              {
                case: { ruleSet: team.acme, name: "does-one-job" },
                points: [{ kind: "principle", ruleSet: team.acme, name: "one-place-decides" }],
              },
            ],
            recipes: [],
          },
        },
      ],
    });
  });

  it("gives a symptom its checks", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "tangled-function";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [{ kind: "symptom", symptom: TANGLED_FUNCTION_LINKS, checks: [BRANCH_COUNT_ADDRESS] }],
    });
  });

  it("gives the rule doer-or-orchestrator, apart from any of the same name another rule set owns, the cases that owe it and the symptoms that may indicate it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "doer-or-orchestrator";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "rule",
          rule: { ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" },
          principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides" },
          cases: [{ ruleSet: TOOL_RULE_SET, name: "does-one-job" }],
          symptoms: [{ ruleSet: TOOL_RULE_SET, name: "tangled-function" }],
        },
      ],
    });
  });

  it("gives the rule acme/doer-or-orchestrator, apart from any of the same name another rule set owns, the cases that owe it and the symptoms that may indicate it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "acme/doer-or-orchestrator";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "rule",
          rule: { ruleSet: team.acme, name: "doer-or-orchestrator" },
          principle: { ruleSet: team.acme, name: "no-hidden-effects" },
          cases: [{ ruleSet: team.acme, name: "causes-an-effect" }],
          symptoms: [{ ruleSet: team.acme, name: "hidden-write" }],
        },
      ],
    });
  });

  it("gives a rule no symptom points at empty lists", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "guard-first";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "rule",
          rule: { ruleSet: TOOL_RULE_SET, name: "guard-first" },
          principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides" },
          cases: [],
          symptoms: [],
        },
      ],
    });
  });

  it("gives the case does-one-job, apart from any of the same name another rule set owns, the symptoms that may indicate it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "does-one-job";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "case",
          case: { ruleSet: TOOL_RULE_SET, name: "does-one-job" },
          owes: [
            { kind: "principle", ruleSet: TOOL_RULE_SET, name: "one-place-decides" },
            { kind: "rule", ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" },
          ],
          symptoms: [{ ruleSet: TOOL_RULE_SET, name: "tangled-function" }],
        },
      ],
    });
  });

  it("gives the case acme/does-one-job, apart from any of the same name another rule set owns, the symptoms that may indicate it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "acme/does-one-job";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "case",
          case: { ruleSet: team.acme, name: "does-one-job" },
          owes: [{ kind: "principle", ruleSet: team.acme, name: "one-place-decides" }],
          symptoms: [{ ruleSet: team.acme, name: "hidden-write" }],
        },
      ],
    });
  });

  it("gives the case acme/causes-an-effect, apart from any of the same name another rule set owns, the symptoms that may indicate it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "acme/causes-an-effect";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "case",
          case: { ruleSet: team.acme, name: "causes-an-effect" },
          owes: [
            { kind: "principle", ruleSet: team.acme, name: "no-hidden-effects" },
            { kind: "rule", ruleSet: team.acme, name: "doer-or-orchestrator" },
          ],
          symptoms: [{ ruleSet: team.acme, name: "hidden-write" }],
        },
      ],
    });
  });

  it("gives the principle one-place-decides, apart from any of the same name another rule set owns, its rules, the cases that owe it and the symptoms that point at it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "one-place-decides";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "principle",
          principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides" },
          rules: [
            { ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" },
            { ruleSet: TOOL_RULE_SET, name: "guard-first" },
          ],
          cases: [{ ruleSet: TOOL_RULE_SET, name: "does-one-job" }],
          symptoms: [],
        },
      ],
    });
  });

  it("gives the principle acme/one-place-decides, apart from any of the same name another rule set owns, its rules, the cases that owe it and the symptoms that point at it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "acme/one-place-decides";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "principle",
          principle: { ruleSet: team.acme, name: "one-place-decides" },
          rules: [{ ruleSet: team.acme, name: "guard-first" }],
          cases: [{ ruleSet: team.acme, name: "does-one-job" }],
          symptoms: [{ ruleSet: team.acme, name: "hidden-write" }],
        },
      ],
    });
  });

  it("gives the principle acme/no-hidden-effects, apart from any of the same name another rule set owns, its rules, the cases that owe it and the symptoms that point at it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "acme/no-hidden-effects";

    const chains = mapNameToChains({ content: team.content, name });

    expect(chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "principle",
          principle: { ruleSet: team.acme, name: "no-hidden-effects" },
          rules: [{ ruleSet: team.acme, name: "doer-or-orchestrator" }],
          cases: [{ ruleSet: team.acme, name: "causes-an-effect" }],
          symptoms: [{ ruleSet: team.acme, name: "hidden-write" }],
        },
      ],
    });
  });

  it.each(["guard-frst", "guard-firsts", "guard-firxt"])(
    "suggests guard-first for the misspelling %s",
    (name) => {
      const acme = createRuleSetName("acme");
      assert(acme.outcome === "ok");
      const team = createTeamContent(acme.value);

      const chains = mapNameToChains({ content: team.content, name });

      expect(chains).toEqual({
        outcome: "failed",
        error: { kind: "chain-unheld", name, closest: ["guard-first"] },
      });
    },
  );

  it("orders closest names of one distance by code unit, not by locale", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const tool: SymptomCatalogue = {
      ...team.tool,
      symptoms: [TANGLED_FUNCTION, { ...TANGLED_FUNCTION, name: "tangled-function-x" }],
    };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: tool },
        { ruleSet: team.acme, catalogue: team.team },
      ],
    });
    const name = "tangled-func";

    const chains = mapNameToChains({ content, name });

    expect(chains).toEqual({
      outcome: "failed",
      error: {
        kind: "chain-unheld",
        name: "tangled-func",
        closest: ["tangled-function", "tangled-function#branch-count", "tangled-function-x"],
      },
    });
  });

  it("names every held name that contains the given text first", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeamContent(acme.value);
    const name = "tangled";

    const chains = mapNameToChains({ content: team.content, name });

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
