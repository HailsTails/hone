import { assert, describe, expect, it } from "vitest";

import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../rule-set/identifier-types.ts";
import { TOOL_RULE_SET } from "../rule-set/rule-set-facts.ts";
import type { OwnedName } from "../rule-set/rule-set-identity.ts";
import {
  createCheckEngines,
  createHeldCheckContent,
  mapChecksToHeldChecks,
  createRuleContent,
  type HeldCheck,
  type IndicatedAddress,
  listOtherChecksOfSymptoms,
  listOwnedChecks,
  mapCheckToBoundEngines,
  mapCheckToEngineBinding,
  mapSymptomToPoints,
  readEngineOfCheck,
} from "./rule-content.ts";
import type {
  Case,
  Check,
  CheckAddress,
  NamedBan,
  Principle,
  Recipe,
  Rule,
  Symptom,
} from "./symptom-catalogue.ts";

const NO_CONTENT = {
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

const HONE_LOOP_KEYWORD: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "loop-keyword",
  title: "Hone's loop keyword",
  seen: "`for`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const HONE_LOOPS: Check = {
  name: "loops",
  symptom: HONE_LOOP_KEYWORD,
  page: "hone/loops.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }],
};

const createAcmeFixtures = (name: RuleSetName) => {
  const acme = { name };

  const acmeLoopKeyword: Symptom = {
    ruleSet: acme,
    name: "loop-keyword",
    title: "Acme's loop keyword",
    seen: "`while`.",
    mayIndicate: [],
    breachUsuallySits: "in the loop",
    recipes: [],
    correctUses: [],
  };

  const acmeLoops: Check = {
    name: "loops",
    symptom: acmeLoopKeyword,
    page: "team/loops.md",
    forms: [],
    findingSpecifics: [],
    engines: [{ name: "walker" }],
  };

  return { acme, acmeLoopKeyword, acmeLoops };
};

describe("symptom", () => {
  it("gives the symptom a catalogue holds at the address", () => {
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            symptoms: [
              {
                ruleSet: TOOL_RULE_SET,
                name: "loop-keyword",
                title: "Loop keyword",
                seen: "`for` or `while`.",
                mayIndicate: [],
                breachUsuallySits: "in the unit",
                recipes: [],
                correctUses: [],
              },
            ],
            checks: [],
            recipes: [],
            cases: [],
            namedBans: [],
            principles: [],
            rules: [],
            recordKinds: [],
            reviewOnlyChecks: [],
          },
        },
      ],
    });

    const symptom = content.symptom({ ruleSet: TOOL_RULE_SET, name: "loop-keyword" });

    expect(symptom).toEqual({
      outcome: "ok",
      value: {
        ruleSet: TOOL_RULE_SET,
        name: "loop-keyword",
        title: "Loop keyword",
        seen: "`for` or `while`.",
        mayIndicate: [],
        breachUsuallySits: "in the unit",
        recipes: [],
        correctUses: [],
      },
    });
  });

  it("refuses an address no catalogue holds, naming it unheld", () => {
    const content = createRuleContent({ catalogues: [] });

    const symptom = content.symptom({ ruleSet: TOOL_RULE_SET, name: "loop-keyword" });

    expect(symptom).toEqual({
      outcome: "failed",
      error: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      },
    });
  });

  it("keeps apart a team's symptom and Hone's of the same name", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoopKeyword } = createAcmeFixtures(acmeName.value);
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, symptoms: [HONE_LOOP_KEYWORD] } },
        { ruleSet: acme, catalogue: { ...NO_CONTENT, symptoms: [acmeLoopKeyword] } },
      ],
    });

    const symptom = content.symptom({ ruleSet: acme, name: "loop-keyword" });

    expect(symptom).toEqual({ outcome: "ok", value: acmeLoopKeyword });
  });
});

describe("createRuleContent", () => {
  it("answers a check with the engines its catalogue gives it", () => {
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, checks: [HONE_LOOPS] } }],
    });

    const held = content.check({
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    });

    expect(held).toStrictEqual({
      outcome: "ok",
      value: {
        name: "loops",
        symptom: HONE_LOOP_KEYWORD,
        page: "hone/loops.md",
        forms: [],
        findingSpecifics: [],
        engines: [{ name: "walker" }],
      },
    });
  });

  it("answers a check by its rule-set-qualified address and names one only another owner holds unheld", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            symptoms: [],
            checks: [
              {
                name: "loops",
                symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
                page: "loop-keyword/loops.md",
                forms: [],
                findingSpecifics: [],
              },
            ],
            recipes: [],
            cases: [],
            namedBans: [],
            principles: [],
            rules: [],
            recordKinds: [],
            reviewOnlyChecks: [],
          },
        },
      ],
    });

    const held = content.check({
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    });
    const unheld = content.check({
      name: "loops",
      symptom: { ruleSet: acme, name: "loop-keyword" },
    });

    expect([held, unheld]).toEqual([
      {
        outcome: "ok",
        value: {
          name: "loops",
          symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
          page: "loop-keyword/loops.md",
          forms: [],
          findingSpecifics: [],
        },
      },
      {
        outcome: "failed",
        error: {
          kind: "check-unheld",
          check: { name: "loops", symptom: { ruleSet: acme, name: "loop-keyword" } },
        },
      },
    ]);
  });

  it("names a check left to review under the rule set that leaves it there, and unheld under another", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme } = createAcmeFixtures(acmeName.value);
    const honeLoops: CheckAddress = {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    };
    const acmeTestBody: CheckAddress = {
      name: "test-body",
      symptom: { ruleSet: acme, name: "loop-keyword" },
    };
    const acmeLoops: CheckAddress = {
      name: "loops",
      symptom: { ruleSet: acme, name: "loop-keyword" },
    };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: { ...NO_CONTENT, reviewOnlyChecks: ["loop-keyword#loops"] },
        },
        {
          ruleSet: acme,
          catalogue: { ...NO_CONTENT, reviewOnlyChecks: ["loop-keyword#test-body"] },
        },
      ],
    });

    const hone = content.check(honeLoops);
    const team = content.check(acmeTestBody);
    const unheld = content.check(acmeLoops);

    expect([hone, team, unheld]).toEqual([
      { outcome: "failed", error: { kind: "check-left-to-review", check: honeLoops } },
      { outcome: "failed", error: { kind: "check-left-to-review", check: acmeTestBody } },
      { outcome: "failed", error: { kind: "check-unheld", check: acmeLoops } },
    ]);
  });

  it("answers a recipe by its owner and name and names a missing one unheld", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: acme,
          catalogue: {
            symptoms: [],
            checks: [],
            recipes: [
              {
                ruleSet: acme,
                name: "stub-with-vi-fn",
                title: "Stub with vi.fn",
                standing: "accepted",
                reason: { text: "It has no body.", standing: "accepted" },
              },
            ],
            cases: [],
            namedBans: [],
            principles: [],
            rules: [],
            recordKinds: [],
            reviewOnlyChecks: [],
          },
        },
      ],
    });

    const held = content.recipe({ ruleSet: acme, name: "stub-with-vi-fn" });
    const unheld = content.recipe({ ruleSet: TOOL_RULE_SET, name: "stub-with-vi-fn" });

    expect([held, unheld]).toEqual([
      {
        outcome: "ok",
        value: {
          ruleSet: acme,
          name: "stub-with-vi-fn",
          title: "Stub with vi.fn",
          standing: "accepted",
          reason: { text: "It has no body.", standing: "accepted" },
        },
      },
      {
        outcome: "failed",
        error: {
          kind: "recipe-unheld",
          recipe: { ruleSet: TOOL_RULE_SET, name: "stub-with-vi-fn" },
        },
      },
    ]);
  });

  it("answers a case under the rule set whose catalogue holds it and names a missing one unheld", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const keepsState: Pick<Case, "name" | "standing" | "owes"> = {
      name: "keeps-state",
      standing: "accepted",
      owes: [],
    };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            ...NO_CONTENT,
            cases: [{ ...keepsState, ruleSet: TOOL_RULE_SET, title: "Hone keeps state" }],
          },
        },
        {
          ruleSet: acme,
          catalogue: {
            ...NO_CONTENT,
            cases: [{ ...keepsState, ruleSet: acme, title: "Acme keeps state" }],
          },
        },
      ],
    });

    const team = content.case({ ruleSet: acme, name: "keeps-state" });
    const unheld = content.case({ ruleSet: TOOL_RULE_SET, name: "hides-state" });

    expect([team, unheld]).toEqual([
      {
        outcome: "ok",
        value: {
          ruleSet: acme,
          name: "keeps-state",
          title: "Acme keeps state",
          standing: "accepted",
          owes: [],
        },
      },
      {
        outcome: "failed",
        error: { kind: "case-unheld", case: { ruleSet: TOOL_RULE_SET, name: "hides-state" } },
      },
    ]);
  });

  it("answers a case by its bare name from a later catalogue and names a name no catalogue holds unheld", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: NO_CONTENT },
        {
          ruleSet: acme,
          catalogue: {
            ...NO_CONTENT,
            cases: [
              {
                ruleSet: acme,
                name: "keeps-state",
                title: "Acme keeps state",
                standing: "accepted",
                owes: [],
              },
            ],
          },
        },
      ],
    });

    const found = content.caseNamed("keeps-state");
    const unheld = content.caseNamed("hides-state");

    expect([found, unheld]).toEqual([
      {
        outcome: "ok",
        value: {
          ruleSet: acme,
          name: "keeps-state",
          title: "Acme keeps state",
          standing: "accepted",
          owes: [],
        },
      },
      { outcome: "failed", error: { kind: "case-name-unheld", case: "hides-state" } },
    ]);
  });

  it("answers the earlier catalogue's case when two catalogues hold a case of the same name", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            ...NO_CONTENT,
            cases: [
              {
                ruleSet: TOOL_RULE_SET,
                name: "keeps-state",
                title: "Hone keeps state",
                standing: "accepted",
                owes: [],
              },
            ],
          },
        },
        {
          ruleSet: acme,
          catalogue: {
            ...NO_CONTENT,
            cases: [
              {
                ruleSet: acme,
                name: "keeps-state",
                title: "Acme keeps state",
                standing: "accepted",
                owes: [],
              },
            ],
          },
        },
      ],
    });

    const found = content.caseNamed("keeps-state");

    expect(found).toEqual({
      outcome: "ok",
      value: {
        ruleSet: TOOL_RULE_SET,
        name: "keeps-state",
        title: "Hone keeps state",
        standing: "accepted",
        owes: [],
      },
    });
  });

  it("answers a named ban whatever its letter case and names another rule set's ban unheld", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            symptoms: [],
            checks: [],
            recipes: [],
            cases: [],
            namedBans: [{ outsideDependency: "Lodash" }],
            principles: [],
            rules: [],
            recordKinds: [],
            reviewOnlyChecks: [],
          },
        },
      ],
    });

    const held = content.namedBan({ ruleSet: TOOL_RULE_SET, outsideDependency: "lodash" });
    const unheld = content.namedBan({ ruleSet: acme, outsideDependency: "lodash" });

    expect([held, unheld]).toEqual([
      { outcome: "ok", value: { outsideDependency: "Lodash" } },
      {
        outcome: "failed",
        error: {
          kind: "named-ban-unheld",
          namedBan: { ruleSet: acme, outsideDependency: "lodash" },
        },
      },
    ]);
  });

  it("gives the tool's symptoms and checks, then each team's, in the order the catalogues came", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoopKeyword, acmeLoops } = createAcmeFixtures(acmeName.value);

    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: { ...NO_CONTENT, symptoms: [HONE_LOOP_KEYWORD], checks: [HONE_LOOPS] },
        },
        {
          ruleSet: acme,
          catalogue: { ...NO_CONTENT, symptoms: [acmeLoopKeyword], checks: [acmeLoops] },
        },
      ],
    });

    const { symptoms, checks } = content;

    expect({ symptoms, checks }).toEqual({
      symptoms: [HONE_LOOP_KEYWORD, acmeLoopKeyword],
      checks: [HONE_LOOPS, acmeLoops],
    });
  });

  it("answers the tool's and a team's principle, rule, case and recipe of one name, each under its own rule set", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const toolPrinciple: Principle = { ruleSet: TOOL_RULE_SET, name: "hidden", title: "Hidden" };
    const toolRule: Rule = { ...toolPrinciple, principle: toolPrinciple, standing: "accepted" };
    const toolCase: Case = { ...toolPrinciple, standing: "accepted", owes: [] };
    const toolRecipe: Recipe = { ...toolCase, reason: { text: "Because.", standing: "accepted" } };
    const teamPrinciple: Principle = { ...toolPrinciple, ruleSet: acme };
    const teamRule: Rule = { ...toolRule, ruleSet: acme, principle: teamPrinciple };
    const teamCase: Case = { ...toolCase, ruleSet: acme };
    const teamRecipe: Recipe = { ...toolRecipe, ruleSet: acme };
    const toolHidden = { ruleSet: TOOL_RULE_SET, name: "hidden" };
    const teamHidden = { ruleSet: acme, name: "hidden" };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            ...NO_CONTENT,
            principles: [toolPrinciple],
            rules: [toolRule],
            cases: [toolCase],
            recipes: [toolRecipe],
          },
        },
        {
          ruleSet: acme,
          catalogue: {
            ...NO_CONTENT,
            principles: [teamPrinciple],
            rules: [teamRule],
            cases: [teamCase],
            recipes: [teamRecipe],
          },
        },
      ],
    });

    const answered = {
      principles: [content.principle(toolHidden), content.principle(teamHidden)],
      rules: [content.rule(toolHidden), content.rule(teamHidden)],
      cases: [content.case(toolHidden), content.case(teamHidden)],
      recipes: [content.recipe(toolHidden), content.recipe(teamHidden)],
    };

    expect(answered).toEqual({
      principles: [
        { outcome: "ok", value: toolPrinciple },
        { outcome: "ok", value: teamPrinciple },
      ],
      rules: [
        { outcome: "ok", value: toolRule },
        { outcome: "ok", value: teamRule },
      ],
      cases: [
        { outcome: "ok", value: toolCase },
        { outcome: "ok", value: teamCase },
      ],
      recipes: [
        { outcome: "ok", value: toolRecipe },
        { outcome: "ok", value: teamRecipe },
      ],
    });
  });

  it("gives the tool's recipes, then a team's, whichever catalogue comes first", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const toolRecipe = {
      ruleSet: TOOL_RULE_SET,
      name: "guard-clauses",
      title: "Guard clauses",
      standing: "accepted",
      reason: { text: "it reads flat", standing: "accepted" },
    } as const;
    const teamRecipe = { ...toolRecipe, ruleSet: acme, title: "Acme's guard clauses" };

    const content = createRuleContent({
      catalogues: [
        { ruleSet: acme, catalogue: { ...NO_CONTENT, recipes: [teamRecipe] } },
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, recipes: [toolRecipe] } },
      ],
    });

    expect(content.recipes).toEqual([toolRecipe, teamRecipe]);
  });

  it("gives the tool's named bans only, whatever a team catalogue holds", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const toolBan: NamedBan = { outsideDependency: "Lodash" };
    const teamBan: NamedBan = { outsideDependency: "Moment" };

    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, namedBans: [toolBan] } },
        { ruleSet: acme, catalogue: { ...NO_CONTENT, namedBans: [teamBan] } },
      ],
    });

    const { namedBans } = content;

    expect(namedBans).toEqual([toolBan]);
  });

  it("gives the tool's entries first and its named bans only, when a team catalogue is listed first", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoopKeyword, acmeLoops } = createAcmeFixtures(acmeName.value);
    const toolBan: NamedBan = { outsideDependency: "Lodash" };
    const teamBan: NamedBan = { outsideDependency: "Moment" };

    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: acme,
          catalogue: {
            ...NO_CONTENT,
            symptoms: [acmeLoopKeyword],
            checks: [acmeLoops],
            namedBans: [teamBan],
          },
        },
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            ...NO_CONTENT,
            symptoms: [HONE_LOOP_KEYWORD],
            checks: [HONE_LOOPS],
            namedBans: [toolBan],
          },
        },
      ],
    });

    const { symptoms, checks, namedBans } = content;

    expect({ symptoms, checks, namedBans }).toEqual({
      symptoms: [HONE_LOOP_KEYWORD, acmeLoopKeyword],
      checks: [HONE_LOOPS, acmeLoops],
      namedBans: [toolBan],
    });
  });

  it("gives the tool's symptoms, checks and named bans as they are when it is the only catalogue", () => {
    const toolCatalogue = {
      ...NO_CONTENT,
      symptoms: [HONE_LOOP_KEYWORD],
      checks: [HONE_LOOPS],
      namedBans: [{ outsideDependency: "Lodash" }],
    };

    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: toolCatalogue }],
    });

    const { symptoms, checks, namedBans } = content;

    expect({ symptoms, checks, namedBans }).toEqual({
      symptoms: toolCatalogue.symptoms,
      checks: toolCatalogue.checks,
      namedBans: toolCatalogue.namedBans,
    });
  });
});

describe("pointsOfSymptom", () => {
  it("gives every point the symptom's cases make, and names a symptom only another owner holds unheld", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const noHiddenEffects = {
      ruleSet: TOOL_RULE_SET,
      name: "no-hidden-effects",
      title: "No hidden effects",
    };
    const keepsState: Case = {
      ruleSet: TOOL_RULE_SET,
      name: "keeps-state",
      title: "Keeps state",
      standing: "accepted",
      owes: [],
    };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            ...NO_CONTENT,
            symptoms: [
              {
                ...HONE_LOOP_KEYWORD,
                mayIndicate: [
                  {
                    case: keepsState,
                    points: [{ kind: "principle", principle: noHiddenEffects }],
                  },
                  {
                    case: keepsState,
                    points: [{ kind: "principle", principle: noHiddenEffects }],
                  },
                ],
              },
            ],
          },
        },
      ],
    });

    const held = content.pointsOfSymptom({ ruleSet: TOOL_RULE_SET, name: "loop-keyword" });
    const unheld = content.pointsOfSymptom({ ruleSet: acme, name: "loop-keyword" });

    expect([held, unheld]).toEqual([
      {
        outcome: "ok",
        value: [
          { kind: "principle", principle: noHiddenEffects },
          { kind: "principle", principle: noHiddenEffects },
        ],
      },
      {
        outcome: "failed",
        error: { kind: "symptom-unheld", symptom: { ruleSet: acme, name: "loop-keyword" } },
      },
    ]);
  });
});

describe("mapSymptomToPoints", () => {
  it("gives the points of every case a symptom may indicate, in order", () => {
    const keepsState: Case = {
      ruleSet: TOOL_RULE_SET,
      name: "keeps-state",
      title: "Keeps state",
      standing: "accepted",
      owes: [],
    };
    const noHiddenEffects = {
      ruleSet: TOOL_RULE_SET,
      name: "no-hidden-effects",
      title: "No hidden effects",
    };
    const oneJob = { ruleSet: TOOL_RULE_SET, name: "one-job", title: "One job" };
    const symptom = {
      mayIndicate: [
        { case: keepsState, points: [{ kind: "principle", principle: noHiddenEffects }] },
        {
          case: keepsState,
          points: [
            { kind: "principle", principle: oneJob },
            { kind: "principle", principle: noHiddenEffects },
          ],
        },
      ],
    } satisfies Pick<Symptom, "mayIndicate">;

    const points = mapSymptomToPoints({ symptom });

    expect(points).toEqual([
      { kind: "principle", principle: noHiddenEffects },
      { kind: "principle", principle: oneJob },
      { kind: "principle", principle: noHiddenEffects },
    ]);
  });
});

describe("mapCheckToBoundEngines", () => {
  it.each([
    { engine: "eslint", bound: [{ name: "eslint" }] },
    { engine: "oxlint", bound: [] },
  ] as const)("gives the check's bindings on $engine", ({ engine, bound }) => {
    const check = { engines: [{ name: "walker" }, { name: "eslint" }] } as const;

    const engines = mapCheckToBoundEngines({ check, engine });

    expect(engines).toEqual(bound);
  });
});

describe("readEngineOfCheck", () => {
  it("gives the engine of that name the check runs on", () => {
    const check = { engines: [{ name: "walker" }, { name: "eslint" }] } as const;

    const engine = readEngineOfCheck({ check, engine: "eslint" });

    expect(engine).toEqual({ outcome: "ok", value: "eslint" });
  });

  it.each(["oxlint", "biome"])(
    "lists the engines the check runs on when %s isn't one of them",
    (name) => {
      const check = { engines: [{ name: "walker" }, { name: "eslint" }] } as const;

      const engine = readEngineOfCheck({ check, engine: name });

      expect(engine).toEqual({
        outcome: "failed",
        error: { kind: "engine-not-of-check", engines: ["walker", "eslint"] },
      });
    },
  );
});

describe("mapCheckToEngineBinding", () => {
  it.each([
    { engine: "eslint", binding: "bound" },
    { engine: "oxlint", binding: "unbound" },
  ] as const)("says the check is $binding on $engine", ({ engine, binding }) => {
    const check = { engines: [{ name: "walker" }, { name: "eslint" }] } as const;

    const bound = mapCheckToEngineBinding({ check, engine });

    expect(bound).toBe(binding);
  });
});

describe("checksOfSymptom", () => {
  it("lists the checks of a symptom under its own owner, and none for a symptom without checks", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoops } = createAcmeFixtures(acmeName.value);
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, checks: [HONE_LOOPS] } },
        { ruleSet: acme, catalogue: { ...NO_CONTENT, checks: [acmeLoops] } },
      ],
    });

    const team = content.checksOfSymptom({ ruleSet: acme, name: "loop-keyword" });
    const none = content.checksOfSymptom({ ruleSet: acme, name: "rebinding" });

    expect([team, none]).toEqual([[acmeLoops], []]);
  });
});

describe("examplesOfForm", () => {
  it("lists once each example answering the check and the form, in recipe then example order", () => {
    const check = { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } };
    const mapOverRows: Recipe = {
      ruleSet: TOOL_RULE_SET,
      name: "map-over-rows",
      sourceFile: "recipes/map-over-rows.md",
      title: "Map over rows",
      standing: "accepted",
      reason: { text: "It names the result.", standing: "accepted" },
      examples: [
        {
          name: "a-for-of",
          page: "map-over-rows/a-for-of.md",
          answers: [
            { check, form: "a-for-of" },
            { check, form: "a-for-of" },
          ],
        },
        {
          name: "a-while",
          page: "map-over-rows/a-while.md",
          answers: [{ check, form: "a-while" }],
        },
      ],
    };
    const reduceToATotal: Recipe = {
      ruleSet: TOOL_RULE_SET,
      name: "reduce-to-a-total",
      title: "Reduce to a total",
      standing: "accepted",
      reason: { text: "It names the total.", standing: "accepted" },
      examples: [
        {
          name: "a-sum",
          page: "reduce-to-a-total/a-sum.md",
          answers: [{ check, form: "a-for-of" }],
        },
      ],
    };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: { ...NO_CONTENT, recipes: [mapOverRows, reduceToATotal] },
        },
      ],
    });

    const examples = content.examplesOfForm({ check, form: "a-for-of" });

    expect(examples).toEqual([
      {
        name: "a-for-of",
        page: "map-over-rows/a-for-of.md",
        answers: [
          { check, form: "a-for-of" },
          { check, form: "a-for-of" },
        ],
      },
      {
        name: "a-sum",
        page: "reduce-to-a-total/a-sum.md",
        answers: [{ check, form: "a-for-of" }],
      },
    ]);
  });

  it("lists no example for another form or another owner's check of the same name", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const check = { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            ...NO_CONTENT,
            recipes: [
              {
                ruleSet: TOOL_RULE_SET,
                name: "map-over-rows",
                title: "Map over rows",
                standing: "accepted",
                reason: { text: "It names the result.", standing: "accepted" },
                examples: [
                  {
                    name: "a-for-of",
                    page: "map-over-rows/a-for-of.md",
                    answers: [{ check, form: "a-for-of" }],
                  },
                ],
              },
            ],
          },
        },
      ],
    });

    const otherForm = content.examplesOfForm({ check, form: "a-while" });
    const otherOwner = content.examplesOfForm({
      check: { ...check, symptom: { ruleSet: acme, name: "loop-keyword" } },
      form: "a-for-of",
    });

    expect([otherForm, otherOwner]).toEqual([[], []]);
  });
});

describe("formHome", () => {
  it("answers the check that declares a form to any check of its owner that asks for it", () => {
    const forOfLoops: Check = {
      ...HONE_LOOPS,
      forms: [{ name: "a-for-of", fix: "Map over the rows." }],
    };
    const loopBodies: Check = { ...HONE_LOOPS, name: "loop-bodies" };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: { ...NO_CONTENT, checks: [loopBodies, forOfLoops] },
        },
      ],
    });

    const home = content.formHome({
      check: { name: "loop-bodies", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
      form: "a-for-of",
    });

    expect(home).toEqual(forOfLoops);
  });

  it("answers no check for a form no check declares, nor for one only another owner declares", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoops } = createAcmeFixtures(acmeName.value);
    const whileLoops: Check = {
      ...acmeLoops,
      forms: [{ name: "a-while", fix: "Map over the rows." }],
    };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, checks: [HONE_LOOPS] } },
        { ruleSet: acme, catalogue: { ...NO_CONTENT, checks: [whileLoops] } },
      ],
    });
    const check = { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } };

    const undeclared = content.formHome({ check, form: "a-for-of" });
    const otherOwner = content.formHome({ check, form: "a-while" });

    expect(undeclared).toBeUndefined();
    expect(otherOwner).toBeUndefined();
  });
});

describe("createCheckEngines", () => {
  it("answers a team's check on an engine it is bound to, apart from Hone's of the same name", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoops } = createAcmeFixtures(acmeName.value);
    const engines = createCheckEngines({
      catalogues: [{ checks: [HONE_LOOPS] }, { checks: [acmeLoops] }],
    });

    const team = engines.checkOnEngine({
      ruleSet: acme,
      check: "loop-keyword#loops",
      engine: "walker",
    });

    expect(team).toEqual({ outcome: "ok", value: acmeLoops });
  });

  it("names a check its owner does not hold unheld", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoops } = createAcmeFixtures(acmeName.value);
    const engines = createCheckEngines({
      catalogues: [{ checks: [HONE_LOOPS] }, { checks: [acmeLoops] }],
    });

    const unheld = engines.checkOnEngine({
      ruleSet: acme,
      check: "loop-keyword#missing",
      engine: "walker",
    });

    expect(unheld).toEqual({
      outcome: "failed",
      error: {
        kind: "observed-check-unheld",
        observed: { ruleSet: acme, check: "loop-keyword#missing", engine: "walker" },
      },
    });
  });

  it("names an engine the check is not bound to unbound", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acmeLoops } = createAcmeFixtures(acmeName.value);
    const engines = createCheckEngines({
      catalogues: [{ checks: [HONE_LOOPS] }, { checks: [acmeLoops] }],
    });

    const unbound = engines.checkOnEngine({
      ruleSet: TOOL_RULE_SET,
      check: "loop-keyword#loops",
      engine: "eslint",
    });

    expect(unbound).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-unbound",
        observed: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops", engine: "eslint" },
      },
    });
  });

  it("names only the address and engine of a miss, whatever else the observation carries", () => {
    const engines = createCheckEngines({ catalogues: [{ checks: [HONE_LOOPS] }] });
    const finding = {
      ruleSet: TOOL_RULE_SET,
      check: "loop-keyword#missing",
      engine: "walker",
      file: "src/a.ts",
      anchor: { line: 3, column: 0 },
      snippet: "for (const each of items) {",
    } as const;

    const unheld = engines.checkOnEngine(finding);

    expect(unheld).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "observed-check-unheld",
        observed: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#missing", engine: "walker" },
      },
    });
  });

  it("lists every check it holds, across catalogues", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acmeLoops } = createAcmeFixtures(acmeName.value);

    const engines = createCheckEngines({
      catalogues: [{ checks: [HONE_LOOPS] }, { checks: [acmeLoops] }],
    });

    const checks = engines.checks;

    expect(checks).toEqual([HONE_LOOPS, acmeLoops]);
  });

  it("answers the held check it was given, with its held symptom", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoops } = createAcmeFixtures(acmeName.value);
    const held: HeldCheck<"title"> = {
      ...acmeLoops,
      heldSymptom: { title: "Acme's loop keyword" },
    };
    const engines = createCheckEngines({ catalogues: [{ checks: [held] }] });

    const team = engines.checkOnEngine({
      ruleSet: acme,
      check: "loop-keyword#loops",
      engine: "walker",
    });

    expect(team).toEqual({ outcome: "ok", value: held });
  });
});

describe("createHeldCheckContent", () => {
  it("finds each held check by its owner's address, apart from another owner's of the same name", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acmeLoopKeyword, acmeLoops } = createAcmeFixtures(acmeName.value);
    const honeHeld = { ...HONE_LOOPS, heldSymptom: HONE_LOOP_KEYWORD };
    const acmeHeld = { ...acmeLoops, heldSymptom: acmeLoopKeyword };
    const content = createHeldCheckContent({ checks: [honeHeld, acmeHeld] });

    const found = content.check(acmeLoops);

    expect(found).toEqual({ outcome: "ok", value: acmeHeld });
  });

  it("finds no check it was not given", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acmeLoops } = createAcmeFixtures(acmeName.value);
    const content = createHeldCheckContent({
      checks: [{ ...HONE_LOOPS, heldSymptom: HONE_LOOP_KEYWORD }],
    });

    const found = content.check(acmeLoops);

    expect(found).toEqual({ outcome: "failed", error: { kind: "check-unheld", check: acmeLoops } });
  });
});

describe("mapChecksToHeldChecks", () => {
  it("holds each check with its own owner's symptom, apart from another owner's of the same name", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoopKeyword, acmeLoops } = createAcmeFixtures(acmeName.value);
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, symptoms: [HONE_LOOP_KEYWORD] } },
        { ruleSet: acme, catalogue: { ...NO_CONTENT, symptoms: [acmeLoopKeyword] } },
      ],
    });

    const held = mapChecksToHeldChecks({ content, checks: [HONE_LOOPS, acmeLoops] });

    expect(held).toEqual({
      outcome: "ok",
      value: [
        { ...HONE_LOOPS, heldSymptom: HONE_LOOP_KEYWORD },
        { ...acmeLoops, heldSymptom: acmeLoopKeyword },
      ],
    });
  });

  it("holds the checks it is handed with their symptoms from the content it is handed", () => {
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, symptoms: [HONE_LOOP_KEYWORD] } },
      ],
    });

    const held = mapChecksToHeldChecks({ content, checks: [HONE_LOOPS] });

    expect(held).toEqual({
      outcome: "ok",
      value: [{ ...HONE_LOOPS, heldSymptom: HONE_LOOP_KEYWORD }],
    });
  });

  it("fails naming the symptom a check names that the content does not hold", () => {
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: NO_CONTENT }],
    });

    const held = mapChecksToHeldChecks({ content, checks: [HONE_LOOPS] });

    expect(held).toEqual({
      outcome: "failed",
      error: { kind: "symptom-unheld", symptom: HONE_LOOP_KEYWORD },
    });
  });
});

describe("listOtherChecksOfSymptoms", () => {
  it("lists the checks that share a symptom with those given and aren't among them, in the catalogue's order", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoops } = createAcmeFixtures(acmeName.value);
    const testBody: Check = { ...HONE_LOOPS, name: "test-body" };
    const layering: Check = {
      ...HONE_LOOPS,
      name: "layering",
      symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
    };
    const acmeLayering: Check = {
      ...acmeLoops,
      name: "layering",
      symptom: { ruleSet: acme, name: "rebinding" },
    };
    const acmeReassignment: Check = { ...acmeLayering, name: "reassignment" };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: { ...NO_CONTENT, checks: [layering, testBody, HONE_LOOPS] },
        },
        {
          ruleSet: acme,
          catalogue: { ...NO_CONTENT, checks: [acmeLoops, acmeReassignment, acmeLayering] },
        },
      ],
    });

    const others = listOtherChecksOfSymptoms({
      content,
      checks: [
        { name: "layering", symptom: { ruleSet: acme, name: "rebinding" } },
        { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
      ],
    });

    expect(others).toEqual([
      { name: "test-body", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
      { name: "reassignment", symptom: { ruleSet: acme, name: "rebinding" } },
    ]);
  });
});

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

const HANDED_WHAT_IT_USES: Case = { ...DOES_ONE_JOB, name: "handed-what-it-uses" };

const createChainContent = () =>
  createRuleContent({
    catalogues: [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: {
          ...NO_CONTENT,
          principles: [ONE_PLACE_DECIDES],
          rules: [DOER_OR_ORCHESTRATOR],
          cases: [DOES_ONE_JOB, HANDED_WHAT_IT_USES],
          symptoms: [
            {
              ...HONE_LOOP_KEYWORD,
              mayIndicate: [
                { case: DOES_ONE_JOB, points: [{ kind: "rule", rule: DOER_OR_ORCHESTRATOR }] },
                { case: DOES_ONE_JOB, points: [] },
              ],
              recipes: [
                {
                  ruleSet: TOOL_RULE_SET,
                  name: "guard-clauses",
                  title: "Guard clauses",
                  standing: "accepted",
                  reason: { text: "It reads flat.", standing: "accepted" },
                },
                {
                  ruleSet: TOOL_RULE_SET,
                  name: "composed-orchestrator",
                  title: "Composed orchestrator",
                  standing: "accepted",
                  reason: { text: "Each step is named.", standing: "accepted" },
                },
              ],
            },
            {
              ...HONE_LOOP_KEYWORD,
              name: "class-keyword",
              mayIndicate: [{ case: DOES_ONE_JOB, points: [] }],
            },
          ],
          checks: [HONE_LOOPS],
        },
      },
    ],
  });

describe("rule", () => {
  it("gives a held rule, and names a rule it does not hold unheld", () => {
    const content = createChainContent();
    const missing = { ruleSet: TOOL_RULE_SET, name: "guard-first" };

    const held = content.rule({ ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" });
    const unheld = content.rule(missing);

    expect([held, unheld]).toEqual([
      { outcome: "ok", value: DOER_OR_ORCHESTRATOR },
      { outcome: "failed", error: { kind: "rule-unheld", rule: missing } },
    ]);
  });
});

describe("principle", () => {
  it("gives a held principle, and names a principle it does not hold unheld", () => {
    const content = createChainContent();
    const missing = { ruleSet: TOOL_RULE_SET, name: "no-hidden-effects" };

    const held = content.principle({ ruleSet: TOOL_RULE_SET, name: "one-place-decides" });
    const unheld = content.principle(missing);

    expect([held, unheld]).toEqual([
      { outcome: "ok", value: ONE_PLACE_DECIDES },
      { outcome: "failed", error: { kind: "principle-unheld", principle: missing } },
    ]);
  });
});

describe("symptomLinks", () => {
  it("gives the addresses a held symptom's cases, points and recipes name, and names a symptom it does not hold unheld", () => {
    const content = createChainContent();
    const symptom = { ruleSet: TOOL_RULE_SET, name: "loop-keyword" };
    const missing = { ruleSet: TOOL_RULE_SET, name: "tangled-function" };

    const held = content.symptomLinks(symptom);
    const unheld = content.symptomLinks(missing);

    expect([held, unheld]).toEqual([
      {
        outcome: "ok",
        value: {
          symptom,
          indications: [
            {
              case: { ruleSet: TOOL_RULE_SET, name: "does-one-job" },
              points: [{ kind: "rule", ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" }],
            },
            { case: { ruleSet: TOOL_RULE_SET, name: "does-one-job" }, points: [] },
          ],
          recipes: [
            { ruleSet: TOOL_RULE_SET, name: "guard-clauses" },
            { ruleSet: TOOL_RULE_SET, name: "composed-orchestrator" },
          ],
        },
      },
      { outcome: "failed", error: { kind: "symptom-unheld", symptom: missing } },
    ]);
  });
});

describe("caseOwes", () => {
  it("gives the addresses a held case owes, and names a case it does not hold unheld", () => {
    const content = createChainContent();
    const missing = { ruleSet: TOOL_RULE_SET, name: "keeps-state" };

    const held = content.caseOwes({ ruleSet: TOOL_RULE_SET, name: "does-one-job" });
    const unheld = content.caseOwes(missing);

    expect([held, unheld]).toEqual([
      {
        outcome: "ok",
        value: [{ kind: "rule", ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" }],
      },
      { outcome: "failed", error: { kind: "case-unheld", case: missing } },
    ]);
  });
});

describe("indicatingSymptoms", () => {
  it.each<{ readonly indicated: IndicatedAddress; readonly indicating: readonly OwnedName[] }>([
    {
      indicated: { kind: "case", ruleSet: TOOL_RULE_SET, name: "does-one-job" },
      indicating: [
        { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
        { ruleSet: TOOL_RULE_SET, name: "class-keyword" },
      ],
    },
    {
      indicated: { kind: "rule", ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" },
      indicating: [{ ruleSet: TOOL_RULE_SET, name: "loop-keyword" }],
    },
    {
      indicated: { kind: "principle", ruleSet: TOOL_RULE_SET, name: "one-place-decides" },
      indicating: [],
    },
  ])(
    "gives the symptoms that may indicate $indicated.kind $indicated.name",
    ({ indicated, indicating }) => {
      const content = createChainContent();

      const symptoms = content.indicatingSymptoms(indicated);

      expect(symptoms).toEqual(indicating);
    },
  );
});

describe("owingCases", () => {
  it("gives the cases that owe a point, and none for a point no case owes", () => {
    const content = createChainContent();

    const owing = content.owingCases({
      kind: "rule",
      ruleSet: TOOL_RULE_SET,
      name: "doer-or-orchestrator",
    });
    const none = content.owingCases({
      kind: "principle",
      ruleSet: TOOL_RULE_SET,
      name: "one-place-decides",
    });

    expect([owing, none]).toEqual([
      [
        { ruleSet: TOOL_RULE_SET, name: "does-one-job" },
        { ruleSet: TOOL_RULE_SET, name: "handed-what-it-uses" },
      ],
      [],
    ]);
  });
});

describe("principleRules", () => {
  it("gives the rules a principle holds, and none for a principle that holds none", () => {
    const content = createChainContent();

    const rules = content.principleRules({ ruleSet: TOOL_RULE_SET, name: "one-place-decides" });
    const none = content.principleRules({ ruleSet: TOOL_RULE_SET, name: "no-hidden-effects" });

    expect([rules, none]).toEqual([[{ ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" }], []]);
  });
});

describe("itemAddresses", () => {
  it("gives the address of every check, symptom, rule, case and principle held", () => {
    const content = createChainContent();

    const addresses = content.itemAddresses;

    expect(addresses).toEqual([
      {
        kind: "check",
        check: { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
      },
      { kind: "symptom", ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      { kind: "symptom", ruleSet: TOOL_RULE_SET, name: "class-keyword" },
      { kind: "rule", ruleSet: TOOL_RULE_SET, name: "doer-or-orchestrator" },
      { kind: "case", ruleSet: TOOL_RULE_SET, name: "does-one-job" },
      { kind: "case", ruleSet: TOOL_RULE_SET, name: "handed-what-it-uses" },
      { kind: "principle", ruleSet: TOOL_RULE_SET, name: "one-place-decides" },
    ]);
  });
});

describe("listOwnedChecks", () => {
  it("gives the address of each check every catalogue holds, under the rule set that holds it", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoops } = createAcmeFixtures(acmeName.value);
    const loopBodies: Check = { ...HONE_LOOPS, name: "loop-bodies" };
    const catalogues = [
      { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, checks: [HONE_LOOPS, loopBodies] } },
      { ruleSet: acme, catalogue: { ...NO_CONTENT, checks: [acmeLoops] } },
    ];

    const owned = listOwnedChecks({ catalogues });

    expect(owned).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        check: { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
      },
      {
        ruleSet: TOOL_RULE_SET,
        check: { name: "loop-bodies", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
      },
      { ruleSet: acme, check: { name: "loops", symptom: { ruleSet: acme, name: "loop-keyword" } } },
    ]);
  });
});
