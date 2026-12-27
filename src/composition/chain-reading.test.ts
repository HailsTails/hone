import { assert, describe, expect, it, vi } from "vitest";

import type { PathPort } from "../application/ports/host/path-port.ts";
import type { NamedSettingsReading } from "../application/run/settings/read-settings.ts";
import type { ToolRuleContent } from "../application/run/tool-catalogue.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
import { createRuleContent } from "../domain/language-layer/rule-content.ts";
import { createToolRuleSetInEffect } from "../domain/language-layer/rule-sets-in-effect.ts";
import type {
  Case,
  Principle,
  Symptom,
  SymptomCatalogue,
} from "../domain/language-layer/symptom-catalogue.ts";
import { createRuleSetName } from "../domain/rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../domain/rule-set/identifier-types.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/rule-set-facts.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { type CatalogueStagesOver, readCatalogueChains, readChains } from "./chain-reading.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

const MODULE_URL = "file:///install/src/rule-set.ts";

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

const INSTALL_LOCATIONS = {
  locations: { repoRoot: "/work/shop", installRoot: "/install", moduleExtension: ".ts" },
};

const createCatalogueStagesOver = (request: { readonly settings: NamedSettingsReading }) =>
  vi.fn<CatalogueStagesOver>().mockReturnValue({
    catalogue: vi
      .fn<VersionTwoStages["catalogue"]>()
      .mockReturnValue({ outcome: "ok", value: TOOL_RULE_CONTENT }),
    settings: vi
      .fn<VersionTwoStages["settings"]>()
      .mockReturnValue({ outcome: "ok", value: request.settings }),
  });

describe("readChains", () => {
  it("gives no-hidden-effects its chain over the catalogue read for the API's install, the team's rule set included", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeam(acme.value);
    const catalogueStagesOver = createCatalogueStagesOver({ settings: team.settings });

    const read = readChains({
      path: PATH,
      catalogueStagesOver,
      moduleUrl: MODULE_URL,
      repo: "shop",
      name: "no-hidden-effects",
    });

    expect(read).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "principle",
          principle: NO_HIDDEN_EFFECTS,
          rules: [],
          cases: [CAUSES_AN_EFFECT],
          symptoms: [HIDDEN_WRITE],
        },
      ],
    });
    expect(catalogueStagesOver).toHaveBeenCalledExactlyOnceWith(INSTALL_LOCATIONS);
  });

  it("gives acme/no-hidden-effects its chain over the catalogue read for the API's install, the team's rule set included", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeam(acme.value);
    const catalogueStagesOver = createCatalogueStagesOver({ settings: team.settings });

    const read = readChains({
      path: PATH,
      catalogueStagesOver,
      moduleUrl: MODULE_URL,
      repo: "shop",
      name: "acme/no-hidden-effects",
    });

    expect(read).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "principle",
          principle: team.principle,
          rules: [],
          cases: [team.effectCase],
          symptoms: [team.symptom],
        },
      ],
    });
    expect(catalogueStagesOver).toHaveBeenCalledExactlyOnceWith(INSTALL_LOCATIONS);
  });

  it("gives acme/causes-an-effect its chain over the catalogue read for the API's install, the team's rule set included", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeam(acme.value);
    const catalogueStagesOver = createCatalogueStagesOver({ settings: team.settings });

    const read = readChains({
      path: PATH,
      catalogueStagesOver,
      moduleUrl: MODULE_URL,
      repo: "shop",
      name: "acme/causes-an-effect",
    });

    expect(read).toEqual({
      outcome: "ok",
      value: [{ kind: "case", case: team.effectCase, symptoms: [team.symptom] }],
    });
    expect(catalogueStagesOver).toHaveBeenCalledExactlyOnceWith(INSTALL_LOCATIONS);
  });

  it("gives acme/team-write its chain over the catalogue read for the API's install, the team's rule set included", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeam(acme.value);
    const catalogueStagesOver = createCatalogueStagesOver({ settings: team.settings });

    const read = readChains({
      path: PATH,
      catalogueStagesOver,
      moduleUrl: MODULE_URL,
      repo: "shop",
      name: "acme/team-write",
    });

    expect(read).toEqual({
      outcome: "ok",
      value: [{ kind: "symptom", symptom: team.symptom, checks: [] }],
    });
    expect(catalogueStagesOver).toHaveBeenCalledExactlyOnceWith(INSTALL_LOCATIONS);
  });

  it.each([
    {
      case: "the repository resolves to no absolute path",
      path: {
        ...PATH,
        resolve: ({ path }) => ({
          outcome: "failed",
          error: { kind: "working-directory-unusable", path },
        }),
      } satisfies PathPort,
      moduleUrl: MODULE_URL,
      failure: { kind: "arguments-invalid", problem: { kind: "repo-unresolvable", given: "shop" } },
    },
    {
      case: "the API was not loaded from a file",
      path: PATH,
      moduleUrl: "https://example.com/rule-set.js",
      failure: {
        kind: "install-root-unresolvable",
        url: "https://example.com/rule-set.js",
        cause: { kind: "entry-unresolved", detail: "the text is not a file: URL" },
      },
    },
  ] as const)("fails as not read when $case", ({ path, moduleUrl, failure }) => {
    const catalogueStagesOver = vi.fn<CatalogueStagesOver>();

    const read = readChains({
      path,
      catalogueStagesOver,
      moduleUrl,
      repo: "shop",
      name: "no-hidden-effects",
    });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "chain-not-read", failure: { kind: "load-failed", failure } },
    });
    expect(catalogueStagesOver).not.toHaveBeenCalled();
  });

  it("fails naming the name unheld, with the closest names held, when no rule set holds it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const team = createTeam(acme.value);
    const catalogueStagesOver = createCatalogueStagesOver({ settings: team.settings });

    const read = readChains({
      path: PATH,
      catalogueStagesOver,
      moduleUrl: MODULE_URL,
      repo: "shop",
      name: "hidden-wrote",
    });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "chain-unheld", name: "hidden-wrote", closest: ["hidden-write"] },
    });
  });

  it("fails as not read, with the run's load failure, when the install holds no catalogue", () => {
    const catalogueStagesOver = vi.fn<CatalogueStagesOver>().mockReturnValue({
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
    });

    const read = readChains({
      path: PATH,
      catalogueStagesOver,
      moduleUrl: MODULE_URL,
      repo: "shop",
      name: "no-hidden-effects",
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "chain-not-read",
        failure: {
          kind: "run-load-failed",
          failure: {
            context: "catalogue",
            failure: {
              kind: "catalogue-not-read",
              path: "/install/rules",
              reason: { reason: "absent" },
            },
          },
        },
      },
    });
  });
  it("fails as not read, with the run's load failure, when an engine fails", () => {
    const catalogueStagesOver = vi.fn<CatalogueStagesOver>().mockReturnValue({
      catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
        outcome: "failed",
        error: {
          context: "engines",
          failure: {
            kind: "engine-failed",
            engine: "eslint",
            failures: [
              { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
              {
                kind: "plugin-conflict",
                detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
              },
            ],
          },
        },
      }),
      settings: vi.fn<VersionTwoStages["settings"]>(),
    });

    const read = readChains({
      path: PATH,
      catalogueStagesOver,
      moduleUrl: MODULE_URL,
      repo: "shop",
      name: "no-hidden-effects",
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "chain-not-read",
        failure: {
          kind: "run-load-failed",
          failure: {
            context: "engines",
            failure: {
              kind: "engine-failed",
              engine: "eslint",
              failures: [
                {
                  kind: "tool-failed",
                  detail: { kind: "unconverted", text: "the parser crashed" },
                },
                {
                  kind: "plugin-conflict",
                  detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
                },
              ],
            },
          },
        },
      },
    });
  });
});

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
