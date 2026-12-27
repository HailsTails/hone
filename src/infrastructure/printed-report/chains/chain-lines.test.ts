import { describe, expect, it } from "vitest";

import type { ChainUnheld } from "../../../domain/language-layer/chain-unheld.ts";
import type { Chain } from "../../../domain/language-layer/rule-chain.ts";
import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import type {
  Case,
  Principle,
  Rule,
  SymptomCatalogue,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import {
  mapChainsToJson,
  mapChainsToLines,
  mapChainUnheldToJson,
  mapChainUnheldToLine,
} from "./chain-lines.ts";

const ONE_PLACE_DECIDES: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "one-place-decides",
  sourceFile: "/install/rules/principles/one-place-decides.md",
  title: "One place decides",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "doer-or-orchestrator",
  sourceFile: "/install/rules/rules/doer-or-orchestrator.md",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const DOES_ONE_JOB: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "does-one-job",
  sourceFile: "/install/rules/cases/does-one-job.md",
  title: "Does one job",
  standing: "accepted",
  owes: [{ kind: "rule", rule: DOER_OR_ORCHESTRATOR }],
};

const UNPLACED: Principle = { ruleSet: TOOL_RULE_SET, name: "unplaced", title: "Unplaced" };

const CATALOGUE: SymptomCatalogue = {
  principles: [ONE_PLACE_DECIDES, UNPLACED],
  rules: [DOER_OR_ORCHESTRATOR],
  cases: [DOES_ONE_JOB],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  checks: [],
  reviewOnlyChecks: [],
  namedBans: [],
};

const CONTENT = createRuleContent({
  catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: CATALOGUE }],
});

const CASE_CHAIN: Chain = {
  kind: "case",
  case: { ruleSet: TOOL_RULE_SET, name: "does-one-job" },
  owes: [{ kind: "rule", ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" }],
  symptoms: [],
};

describe("mapChainsToLines", () => {
  it("prints one line for each link, its kind, name, page and title, with a blank line between chains", () => {
    const ruleChain: Chain = {
      kind: "rule",
      rule: { ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" },
      principle: { ruleSet: TOOL_RULE_SET, name: "one-place-decides" },
      cases: [{ ruleSet: TOOL_RULE_SET, name: "does-one-job" }],
      symptoms: [],
    };
    const chains = [ruleChain, CASE_CHAIN];

    const lines = mapChainsToLines({
      chains,
      content: CONTENT,
      showPage: ({ target }) => target,
    });

    expect(lines).toEqual([
      "rule doer-or-orchestrator /install/rules/rules/doer-or-orchestrator.md Doer or orchestrator",
      "principle one-place-decides /install/rules/principles/one-place-decides.md One place decides",
      "case does-one-job /install/rules/cases/does-one-job.md Does one job",
      "",
      "case does-one-job /install/rules/cases/does-one-job.md Does one job",
      "rule doer-or-orchestrator /install/rules/rules/doer-or-orchestrator.md Doer or orchestrator",
    ]);
  });

  it("leaves out the page of an link that has none", () => {
    const chains: readonly Chain[] = [
      {
        kind: "principle",
        principle: { ruleSet: TOOL_RULE_SET, name: "unplaced" },
        rules: [],
        cases: [],
        symptoms: [],
      },
    ];

    const lines = mapChainsToLines({
      chains,
      content: CONTENT,
      showPage: ({ target }) => target,
    });

    expect(lines).toEqual(["principle unplaced Unplaced"]);
  });
});

describe("mapChainsToJson", () => {
  it("prints the name asked for and each chain's kind and links, as JSON indented by two spaces", () => {
    const chains = [CASE_CHAIN];

    const json = mapChainsToJson({
      name: "does-one-job",
      chains,
      content: CONTENT,
      showPage: ({ target }) => target,
    });

    expect(json).toBe(`{
  "name": "does-one-job",
  "chains": [
    {
      "kind": "case",
      "links": [
        {
          "kind": "case",
          "name": "does-one-job",
          "page": "/install/rules/cases/does-one-job.md",
          "title": "Does one job"
        },
        {
          "kind": "rule",
          "name": "doer-or-orchestrator",
          "page": "/install/rules/rules/doer-or-orchestrator.md",
          "title": "Doer or orchestrator"
        }
      ]
    }
  ]
}`);
  });
});

describe("mapChainUnheldToLine", () => {
  it.each([
    {
      closest: ["doer-or-orchestrator", "does-one-job"],
      line: /\bdoer-or-orchestrater\b.*\bdoer-or-orchestrator\b.*\bdoes-one-job$/u,
    },
    { closest: [], line: /\bdoer-or-orchestrater\b.*\w$/u },
  ])("names what is closest, given $closest", ({ closest, line }) => {
    const unheld: ChainUnheld = { kind: "chain-unheld", name: "doer-or-orchestrater", closest };

    const printed = mapChainUnheldToLine({ unheld });

    expect(printed).toMatch(line);
  });
});

describe("mapChainUnheldToJson", () => {
  it("prints the name asked for and the closest held names", () => {
    const unheld: ChainUnheld = {
      kind: "chain-unheld",
      name: "doer-or-orchestrater",
      closest: ["doer-or-orchestrator"],
    };

    const json = mapChainUnheldToJson({ unheld });

    expect(json).toBe(`{
  "name": "doer-or-orchestrater",
  "closest": [
    "doer-or-orchestrator"
  ]
}`);
  });
});
