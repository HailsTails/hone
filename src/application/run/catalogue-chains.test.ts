import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import { createToolRuleSetInEffect } from "../../domain/language-layer/rule-sets-in-effect.ts";
import type {
  Case,
  Principle,
  Symptom,
  SymptomCatalogue,
} from "../../domain/language-layer/symptom-catalogue.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../../domain/rule-set/identifier-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { readCatalogueChains } from "./catalogue-chains.ts";
import type { NamedSettingsReading } from "./settings/read-settings.ts";
import type { ToolRuleContent } from "./tool-catalogue.ts";
import type { VersionTwoStages } from "./version-two-run.ts";

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  sourceFile: "/install/rules/principles/no-hidden-effects.md",
  title: "No hidden effects",
};

const CAUSES_AN_EFFECT: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "causes-an-effect",
  sourceFile: "/install/rules/cases/causes-an-effect.md",
  title: "Causes an effect",
  standing: "accepted",
  owes: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
};

const HIDDEN_WRITE: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "hidden-write",
  sourceFile: "/install/rules/typescript/symptoms/hidden-write.md",
  title: "Hidden write",
  seen: "A write no caller sees.",
  mayIndicate: [
    { case: CAUSES_AN_EFFECT, points: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }] },
  ],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const TOOL_CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [CAUSES_AN_EFFECT],
  recipes: [],
  recordKinds: [],
  symptoms: [HIDDEN_WRITE],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const TOOL_RULE_CONTENT: ToolRuleContent = {
  tool: createToolRuleSetInEffect({ tool: TOOL_CATALOGUE }),
  createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>(),
};

const createTeam = (name: RuleSetName) => {
  const ruleSet = { name };
  const principle: Principle = {
    ...NO_HIDDEN_EFFECTS,
    ruleSet,
    sourceFile: "/work/shop/team-rules/rules/principles/no-hidden-effects.md",
  };
  const effectCase: Case = {
    ...CAUSES_AN_EFFECT,
    ruleSet,
    sourceFile: "/work/shop/team-rules/rules/cases/causes-an-effect.md",
    owes: [{ kind: "principle", principle }],
  };
  const symptom: Symptom = {
    ...HIDDEN_WRITE,
    ruleSet,
    name: "team-write",
    sourceFile: "/work/shop/team-rules/rules/typescript/symptoms/team-write.md",
    title: "Team write",
    mayIndicate: [{ case: effectCase, points: [{ kind: "principle", principle }] }],
  };
  const externalCatalogues = [
    {
      ruleSet,
      catalogue: {
        ...TOOL_CATALOGUE,
        principles: [principle],
        cases: [effectCase],
        symptoms: [symptom],
      },
    },
  ];
  const settings: NamedSettingsReading = {
    content: createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: TOOL_CATALOGUE }, ...externalCatalogues],
    }),
    available: [],
    selection: { selected: [], notAdopted: [], notRun: [], excluded: [], eslintConfigRoots: [] },
    runSettings: { reportOutput: "actionable", assessment: { forfeiture: "this-run" } },
    eslintConfigLookup: { lookup: "detected" },
    eslintProjectionKind: "mjs",
    target: undefined,
    conventions: DEFAULT_CONVENTIONS,
    notes: [],
  };
  return { principle, effectCase, symptom, settings };
};

describe("readCatalogueChains", () => {
  it("gives the settled rule content, team rule set included", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeam(acme.value);
    const stages = {
      catalogue: vi
        .fn<VersionTwoStages["catalogue"]>()
        .mockReturnValue({ outcome: "ok", value: TOOL_RULE_CONTENT }),
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: team.settings }),
    };

    const read = readCatalogueChains({ stages, name: "acme/team-write" });

    assert(read.outcome === "ok", "the catalogue was read");
    expect(read.value.content).toBe(team.settings.content);
  });

  it("gives the chain for the name in a team rule set", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeam(acme.value);
    const stages = {
      catalogue: vi
        .fn<VersionTwoStages["catalogue"]>()
        .mockReturnValue({ outcome: "ok", value: TOOL_RULE_CONTENT }),
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: team.settings }),
    };
    const ruleSet = { name: acme.value };

    const read = readCatalogueChains({ stages, name: "acme/team-write" });

    assert(read.outcome === "ok", "the catalogue was read");
    expect(read.value.chains).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "symptom",
          symptom: {
            symptom: { ruleSet, name: "team-write" },
            indications: [
              {
                case: { ruleSet, name: "causes-an-effect" },
                points: [{ kind: "principle", ruleSet, name: "no-hidden-effects" }],
              },
            ],
            recipes: [],
          },
          checks: [],
        },
      ],
    });
  });

  it("gives the rule content with the refusal for a name nothing holds", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeam(acme.value);
    const stages = {
      catalogue: vi
        .fn<VersionTwoStages["catalogue"]>()
        .mockReturnValue({ outcome: "ok", value: TOOL_RULE_CONTENT }),
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: team.settings }),
    };

    const read = readCatalogueChains({ stages, name: "hidden-wrote" });

    assert(read.outcome === "ok", "the catalogue was read");
    expect(read.value.chains).toEqual({
      outcome: "failed",
      error: { kind: "chain-unheld", name: "hidden-wrote", closest: ["hidden-write"] },
    });
  });

  it("gives the run's own load failure when the catalogue cannot be read", () => {
    const stages = {
      catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
        outcome: "failed",
        error: {
          context: "catalogue",
          failure: {
            kind: "catalogue-not-read",
            path: "/install/rules",
            reason: { reason: "absent" },
          },
        },
      }),
      settings: vi.fn<VersionTwoStages["settings"]>(),
    };

    const read = readCatalogueChains({ stages, name: "acme/team-write" });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        context: "catalogue",
        failure: {
          kind: "catalogue-not-read",
          path: "/install/rules",
          reason: { reason: "absent" },
        },
      },
    });
  });
});
