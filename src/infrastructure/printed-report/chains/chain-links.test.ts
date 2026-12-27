import { assert, describe, expect, it } from "vitest";

import type { Chain } from "../../../domain/language-layer/rule-chain.ts";
import type {
  AuthorisedLocationKind,
  Case,
  Check,
  Principle,
  Recipe,
  Rule,
  Symptom,
  SymptomCatalogue,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { TeamRuleSet } from "../../../domain/rule-set/rule-set-identity-types.ts";
import { mapChainToLinks } from "./chain-links.ts";

const ONE_PLACE_DECIDES: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "one-place-decides",
  sourceFile: "/install/rules/principles/one-place-decides.md",
  title: "One place decides",
};

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  sourceFile: "/install/rules/principles/no-hidden-effects.md",
  title: "No hidden effects",
};

const PORTS_DECLARED_INSIDE: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "ports-declared-inside",
  sourceFile: "/install/rules/rules/ports-declared-inside.md",
  title: "Ports declared inside",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const NEEDS_THE_CURRENT_TIME: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "needs-the-current-time",
  sourceFile: "/install/rules/cases/needs-the-current-time.md",
  title: "Needs the current time",
  standing: "accepted",
  owes: [{ kind: "rule", rule: PORTS_DECLARED_INSIDE }],
};

const WORLD_VALUES: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "world-values-through-a-port",
  sourceFile: "/install/rules/typescript/recipes/world-values-through-a-port.md",
  title: "World values through a port",
  standing: "accepted",
  reason: { text: "the world is passed in", standing: "accepted" },
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const { sourceFile: caseFile, ...currentTime } = NEEDS_THE_CURRENT_TIME;
const { sourceFile: ruleFile, ...ports } = PORTS_DECLARED_INSIDE;
const { sourceFile: recipeFile, ...worldValues } = WORLD_VALUES;
const DATE_USED_DIRECTLY: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "date-used-directly",
  sourceFile: "/install/rules/typescript/symptoms/date-used-directly.md",
  title: "Date used directly",
  seen: "Any use of Date.",
  mayIndicate: [
    {
      case: currentTime,
      points: [{ kind: "rule", rule: ports }],
    },
    {
      case: NEEDS_THE_CURRENT_TIME,
      situation: "in a test",
      points: [
        { kind: "rule", rule: PORTS_DECLARED_INSIDE },
        { kind: "principle", principle: NO_HIDDEN_EFFECTS },
      ],
    },
  ],
  breachUsuallySits: "in the unit",
  recipes: [worldValues],
  correctUses: [
    {
      situation: "correct use",
      kind: AUTHORISED_LOCATION_KIND,
      at: "on the clock adapter",
      binds: [],
    },
    { situation: "a vendored copy", kind: AUTHORISED_LOCATION_KIND, binds: [] },
  ],
};

const CLOCK_SOURCES: Check = {
  name: "clock-sources",
  symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
  page: "/install/rules/typescript/symptoms/date-used-directly/clock-sources.md",
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
};

const createTeamFixtures = (request: { readonly acme: TeamRuleSet }) => {
  const teamOnePlaceDecides: Principle = {
    ...ONE_PLACE_DECIDES,
    ruleSet: request.acme,
    sourceFile: "/repo/team/rules/principles/one-place-decides.md",
  };

  const teamPortsDeclaredInside: Rule = {
    ...PORTS_DECLARED_INSIDE,
    ruleSet: request.acme,
    sourceFile: "/repo/team/rules/rules/ports-declared-inside.md",
    principle: teamOnePlaceDecides,
  };

  const teamNeedsTheCurrentTime: Case = {
    ...NEEDS_THE_CURRENT_TIME,
    ruleSet: request.acme,
    sourceFile: "/repo/team/rules/cases/needs-the-current-time.md",
    owes: [{ kind: "rule", rule: teamPortsDeclaredInside }],
  };

  const teamSymptom: Symptom = {
    ...DATE_USED_DIRECTLY,
    ruleSet: request.acme,
    name: "moment-imported",
    sourceFile: "/repo/team/rules/typescript/symptoms/moment-imported.md",
    title: "Moment imported",
    mayIndicate: [],
    recipes: [],
    correctUses: [],
  };

  const catalogue: SymptomCatalogue = {
    principles: [ONE_PLACE_DECIDES, NO_HIDDEN_EFFECTS, teamOnePlaceDecides],
    rules: [PORTS_DECLARED_INSIDE, teamPortsDeclaredInside],
    cases: [NEEDS_THE_CURRENT_TIME, teamNeedsTheCurrentTime],
    recipes: [WORLD_VALUES],
    recordKinds: [AUTHORISED_LOCATION_KIND],
    symptoms: [DATE_USED_DIRECTLY, teamSymptom],
    checks: [CLOCK_SOURCES],
    reviewOnlyChecks: [],
    namedBans: [],
  };

  return { teamPortsDeclaredInside, teamNeedsTheCurrentTime, teamSymptom, catalogue };
};

describe("mapChainToLinks", () => {
  it("gives a check its page, then its symptom with each case, rule, principle, recipe and correct use it names, each page read from the catalogue's own link, once each", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const { catalogue } = createTeamFixtures({ acme: { name: acme.value } });
    const chain: Chain = { kind: "check", check: CLOCK_SOURCES, symptom: DATE_USED_DIRECTLY };

    const links = mapChainToLinks({
      chain,
      catalogue,
      showPage: ({ target }) => `shown:${target}`,
    });

    expect(links).toEqual([
      {
        kind: "check",
        name: "date-used-directly#clock-sources",
        page: "shown:/install/rules/typescript/symptoms/date-used-directly/clock-sources.md",
        title: undefined,
      },
      {
        kind: "symptom",
        name: "date-used-directly",
        page: "shown:/install/rules/typescript/symptoms/date-used-directly.md",
        title: "Date used directly",
      },
      {
        kind: "case",
        name: "needs-the-current-time",
        page: "shown:/install/rules/cases/needs-the-current-time.md",
        title: "Needs the current time",
      },
      {
        kind: "rule",
        name: "ports-declared-inside",
        page: "shown:/install/rules/rules/ports-declared-inside.md",
        title: "Ports declared inside",
      },
      {
        kind: "principle",
        name: "no-hidden-effects",
        page: "shown:/install/rules/principles/no-hidden-effects.md",
        title: "No hidden effects",
      },
      {
        kind: "recipe",
        name: "world-values-through-a-port",
        page: "shown:/install/rules/typescript/recipes/world-values-through-a-port.md",
        title: "World values through a port",
      },
      {
        kind: "correct-use",
        name: "authorised-location",
        page: "shown:/install/rules/typescript/symptoms/date-used-directly.md",
        title: "correct use on the clock adapter",
      },
      {
        kind: "correct-use",
        name: "authorised-location",
        page: "shown:/install/rules/typescript/symptoms/date-used-directly.md",
        title: "a vendored copy",
      },
    ]);
  });

  it("gives a team symptom its own page and owned name, then each check that sees it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const { catalogue, teamSymptom } = createTeamFixtures({ acme: { name: acme.value } });
    const chain: Chain = { kind: "symptom", symptom: teamSymptom, checks: [CLOCK_SOURCES] };

    const links = mapChainToLinks({
      chain,
      catalogue,
      showPage: ({ target }) => target,
    });

    expect(links).toEqual([
      {
        kind: "symptom",
        name: "acme/moment-imported",
        page: "/repo/team/rules/typescript/symptoms/moment-imported.md",
        title: "Moment imported",
      },
      {
        kind: "check",
        name: "date-used-directly#clock-sources",
        page: "/install/rules/typescript/symptoms/date-used-directly/clock-sources.md",
        title: undefined,
      },
    ]);
  });

  it("gives a rule its principle, the cases that owe it and the symptoms that may indicate it, naming each symptom without what it names", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const { catalogue } = createTeamFixtures({ acme: { name: acme.value } });
    const chain: Chain = {
      kind: "rule",
      rule: PORTS_DECLARED_INSIDE,
      cases: [NEEDS_THE_CURRENT_TIME],
      symptoms: [DATE_USED_DIRECTLY],
    };

    const links = mapChainToLinks({
      chain,
      catalogue,
      showPage: ({ target }) => target,
    });

    expect(links).toEqual([
      {
        kind: "rule",
        name: "ports-declared-inside",
        page: "/install/rules/rules/ports-declared-inside.md",
        title: "Ports declared inside",
      },
      {
        kind: "principle",
        name: "one-place-decides",
        page: "/install/rules/principles/one-place-decides.md",
        title: "One place decides",
      },
      {
        kind: "case",
        name: "needs-the-current-time",
        page: "/install/rules/cases/needs-the-current-time.md",
        title: "Needs the current time",
      },
      {
        kind: "symptom",
        name: "date-used-directly",
        page: "/install/rules/typescript/symptoms/date-used-directly.md",
        title: "Date used directly",
      },
    ]);
  });

  it("gives a team rule, its principle and the case that owes it their owned names and the pages of the team's own files, apart from Hone's items of the same names", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const { catalogue, teamPortsDeclaredInside, teamNeedsTheCurrentTime } = createTeamFixtures({
      acme: { name: acme.value },
    });
    const chain: Chain = {
      kind: "rule",
      rule: teamPortsDeclaredInside,
      cases: [teamNeedsTheCurrentTime],
      symptoms: [],
    };

    const links = mapChainToLinks({
      chain,
      catalogue,
      showPage: ({ target }) => target,
    });

    expect(links).toEqual([
      {
        kind: "rule",
        name: "acme/ports-declared-inside",
        page: "/repo/team/rules/rules/ports-declared-inside.md",
        title: "Ports declared inside",
      },
      {
        kind: "principle",
        name: "acme/one-place-decides",
        page: "/repo/team/rules/principles/one-place-decides.md",
        title: "One place decides",
      },
      {
        kind: "case",
        name: "acme/needs-the-current-time",
        page: "/repo/team/rules/cases/needs-the-current-time.md",
        title: "Needs the current time",
      },
    ]);
  });

  it("gives a case what it owes and the symptoms that may indicate it", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const { catalogue, teamSymptom } = createTeamFixtures({ acme: { name: acme.value } });
    const chain: Chain = {
      kind: "case",
      case: NEEDS_THE_CURRENT_TIME,
      symptoms: [teamSymptom],
    };

    const links = mapChainToLinks({
      chain,
      catalogue,
      showPage: ({ target }) => target,
    });

    expect(links).toEqual([
      {
        kind: "case",
        name: "needs-the-current-time",
        page: "/install/rules/cases/needs-the-current-time.md",
        title: "Needs the current time",
      },
      {
        kind: "rule",
        name: "ports-declared-inside",
        page: "/install/rules/rules/ports-declared-inside.md",
        title: "Ports declared inside",
      },
      {
        kind: "symptom",
        name: "acme/moment-imported",
        page: "/repo/team/rules/typescript/symptoms/moment-imported.md",
        title: "Moment imported",
      },
    ]);
  });

  it("gives a principle its rules, cases and symptoms, and no page for an link the catalogue holds without one", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const { catalogue } = createTeamFixtures({ acme: { name: acme.value } });
    const chain: Chain = {
      kind: "principle",
      principle: { ...ONE_PLACE_DECIDES, name: "unplaced" },
      rules: [PORTS_DECLARED_INSIDE],
      cases: [],
      symptoms: [],
    };

    const links = mapChainToLinks({
      chain,
      catalogue,
      showPage: ({ target }) => target,
    });

    expect(links).toEqual([
      { kind: "principle", name: "unplaced", page: undefined, title: "One place decides" },
      {
        kind: "rule",
        name: "ports-declared-inside",
        page: "/install/rules/rules/ports-declared-inside.md",
        title: "Ports declared inside",
      },
    ]);
  });
});
