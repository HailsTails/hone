import { describe, expect, it, vi } from "vitest";

import type { PathPort } from "../application/ports/host/path-port.ts";
import type { NamedSettingsReading } from "../application/run/settings/read-settings.ts";
import type { VersionTwoStages } from "../application/run/version-two-run.ts";
import type { Chain } from "../domain/language-layer/rule-chain.ts";
import type {
  Case,
  Principle,
  Symptom,
  SymptomCatalogue,
} from "../domain/language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../domain/rule-set/clause-address.ts";
import { ruleSetNameOf } from "../domain/rule-set/rule-set-name-of.ts";
import { DEFAULT_CONVENTIONS } from "../domain/settings/conventions.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { type CatalogueStagesOver, readCatalogueChains, readChains } from "./chain-reading.ts";

const ACME = { name: ruleSetNameOf("acme") };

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

const TEAM_NO_HIDDEN_EFFECTS: Principle = {
  ...NO_HIDDEN_EFFECTS,
  ruleSet: ACME,
  sourceFile: "/work/shop/team-rules/rules/principles/no-hidden-effects.md",
};

const TEAM_CAUSES_AN_EFFECT: Case = {
  ...CAUSES_AN_EFFECT,
  ruleSet: ACME,
  sourceFile: "/work/shop/team-rules/rules/cases/causes-an-effect.md",
  owes: [{ kind: "principle", principle: TEAM_NO_HIDDEN_EFFECTS }],
};

const TEAM_WRITE: Symptom = {
  ...HIDDEN_WRITE,
  ruleSet: ACME,
  name: "team-write",
  sourceFile: "/work/shop/team-rules/rules/typescript/symptoms/team-write.md",
  title: "Team write",
  mayIndicate: [
    {
      case: TEAM_CAUSES_AN_EFFECT,
      points: [{ kind: "principle", principle: TEAM_NO_HIDDEN_EFFECTS }],
    },
  ],
};

const TOOL_CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [CAUSES_AN_EFFECT],
  recipes: [],
  recordKinds: [],
  symptoms: [HIDDEN_WRITE],
  clauses: [],
  checks: [],
  namedBans: [],
};

const TEAM_SETTINGS: NamedSettingsReading = {
  externalCatalogues: [
    {
      ruleSet: ACME,
      catalogue: {
        ...TOOL_CATALOGUE,
        principles: [TEAM_NO_HIDDEN_EFFECTS],
        cases: [TEAM_CAUSES_AN_EFFECT],
        symptoms: [TEAM_WRITE],
      },
    },
  ],
  available: [],
  selection: { selected: [], notAdopted: [], notRun: [], excluded: [], eslintConfigRoots: [] },
  runSettings: { reportOutput: "actionable", assessment: { forfeiture: "this-run" } },
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  notes: [],
};

describe("readChains", () => {
  it.each<{ readonly name: string; readonly chains: readonly Chain[] }>([
    {
      name: "no-hidden-effects",
      chains: [
        {
          kind: "principle",
          principle: NO_HIDDEN_EFFECTS,
          rules: [],
          cases: [CAUSES_AN_EFFECT],
          symptoms: [HIDDEN_WRITE],
        },
      ],
    },
    {
      name: "acme/no-hidden-effects",
      chains: [
        {
          kind: "principle",
          principle: TEAM_NO_HIDDEN_EFFECTS,
          rules: [],
          cases: [TEAM_CAUSES_AN_EFFECT],
          symptoms: [TEAM_WRITE],
        },
      ],
    },
    {
      name: "acme/causes-an-effect",
      chains: [{ kind: "case", case: TEAM_CAUSES_AN_EFFECT, symptoms: [TEAM_WRITE] }],
    },
    {
      name: "acme/team-write",
      chains: [{ kind: "symptom", symptom: TEAM_WRITE, checks: [] }],
    },
  ])(
    "gives $name its chain over the catalogue read for the API's install, the team's rule set included",
    ({ name, chains }) => {
      const catalogueStagesOver = vi.fn<CatalogueStagesOver>().mockReturnValue({
        catalogue: vi
          .fn<VersionTwoStages["catalogue"]>()
          .mockReturnValue({ outcome: "ok", value: TOOL_CATALOGUE }),
        settings: vi
          .fn<VersionTwoStages["settings"]>()
          .mockReturnValue({ outcome: "ok", value: TEAM_SETTINGS }),
      });

      const read = readChains({
        path: PATH,
        catalogueStagesOver,
        moduleUrl: MODULE_URL,
        repo: "shop",
        name,
      });

      expect(read).toEqual({ outcome: "ok", value: chains });
      expect(catalogueStagesOver).toHaveBeenCalledExactlyOnceWith({
        locations: { repoRoot: "/work/shop", installRoot: "/install", moduleExtension: ".ts" },
      });
    },
  );

  it.each<{
    readonly failure: string;
    readonly path: PathPort;
    readonly moduleUrl: string;
    readonly detail: string;
  }>([
    {
      failure: "the repository resolves to no absolute path",
      path: {
        ...PATH,
        resolve: ({ path }) => ({
          outcome: "failed",
          error: { kind: "working-directory-unusable", path },
        }),
      },
      moduleUrl: MODULE_URL,
      detail: "arguments-invalid --repo shop resolves to no absolute path",
    },
    {
      failure: "the API was not loaded from a file",
      path: PATH,
      moduleUrl: "https://example.com/rule-set.js",
      detail:
        "install-root-unresolvable https://example.com/rule-set.js the text is not a file: URL",
    },
  ])("fails as not read when $failure", ({ path, moduleUrl, detail }) => {
    const catalogueStagesOver = vi.fn<CatalogueStagesOver>();

    const read = readChains({
      path,
      catalogueStagesOver,
      moduleUrl,
      repo: "shop",
      name: "no-hidden-effects",
    });

    expect(read).toEqual({ outcome: "failed", error: { kind: "chain-not-read", detail } });
    expect(catalogueStagesOver).not.toHaveBeenCalled();
  });

  it("fails as not read, with the run's load failure line, when the install holds no catalogue", () => {
    const catalogueStagesOver = vi.fn<CatalogueStagesOver>().mockReturnValue({
      catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
        outcome: "failed",
        error: {
          context: "shared",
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
        detail:
          "load failure: catalogue-not-read /install/rules: the symptom catalogue is missing from this install; reinstall @hailstails/hone",
      },
    });
  });
});

describe("readCatalogueChains", () => {
  it("gives the settled catalogue, team rule set included, with the chain for the name", () => {
    const stages = {
      catalogue: vi
        .fn<VersionTwoStages["catalogue"]>()
        .mockReturnValue({ outcome: "ok", value: TOOL_CATALOGUE }),
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: TEAM_SETTINGS }),
    };

    const read = readCatalogueChains({ stages, name: "acme/team-write" });

    expect(read).toEqual({
      outcome: "ok",
      value: {
        catalogue: {
          ...TOOL_CATALOGUE,
          principles: [NO_HIDDEN_EFFECTS, TEAM_NO_HIDDEN_EFFECTS],
          cases: [CAUSES_AN_EFFECT, TEAM_CAUSES_AN_EFFECT],
          symptoms: [HIDDEN_WRITE, TEAM_WRITE],
        },
        chains: { outcome: "ok", value: [{ kind: "symptom", symptom: TEAM_WRITE, checks: [] }] },
      },
    });
  });

  it("gives the run's own load failure when the catalogue cannot be read", () => {
    const stages = {
      catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
        outcome: "failed",
        error: {
          context: "shared",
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
        context: "shared",
        failure: {
          kind: "catalogue-not-read",
          path: "/install/rules",
          reason: { reason: "absent" },
        },
      },
    });
  });
});
