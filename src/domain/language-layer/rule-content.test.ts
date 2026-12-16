import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { createClauseAddress } from "../rule-set/create-clause-address.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import type { RuleSetName } from "../rule-set/identifier-types.ts";
import {
  createCheckEngines,
  createHeldCheckContent,
  createHeldChecks,
  mapChecksToHeldChecks,
  createRuleContent,
  type HeldCheck,
  listCheckAddresses,
  mapCheckToBoundEngines,
  mapCheckToEngineBinding,
  mapSymptomToPoints,
} from "./rule-content.ts";
import type { Case, Check, Symptom } from "./symptom-catalogue.ts";

const NO_CONTENT = { symptoms: [], checks: [], recipes: [], cases: [], namedBans: [] };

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
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            symptoms: [],
            checks: [],
            recipes: [],
            cases: [
              {
                ruleSet: TOOL_RULE_SET,
                name: "keeps-state",
                title: "Hone keeps state",
                standing: "accepted",
                owes: [],
              },
            ],
            namedBans: [],
          },
        },
        {
          ruleSet: acme,
          catalogue: {
            symptoms: [],
            checks: [],
            recipes: [],
            cases: [
              {
                ruleSet: acme,
                name: "keeps-state",
                title: "Acme keeps state",
                standing: "accepted",
                owes: [],
              },
            ],
            namedBans: [],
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

describe("checksOfClause", () => {
  it("lists the checks that serve a clause, and none for a clause no check serves", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const rebinding = createClauseAddress("CD-15#rebinding");
    assert(rebinding.outcome === "ok");
    const loopsCheck: Check = { ...HONE_LOOPS, clause: loops.value };
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, checks: [loopsCheck, HONE_LOOPS] } },
      ],
    });

    const served = content.checksOfClause(loops.value);
    const unserved = content.checksOfClause(rebinding.value);

    expect([served, unserved]).toEqual([[loopsCheck], []]);
  });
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
                    anchor: "a-for-of",
                    answers: [
                      { check, form: "a-for-of" },
                      { check, form: "a-for-of" },
                    ],
                  },
                  { anchor: "a-while", answers: [{ check, form: "a-while" }] },
                ],
              },
              {
                ruleSet: TOOL_RULE_SET,
                name: "reduce-to-a-total",
                title: "Reduce to a total",
                standing: "accepted",
                reason: { text: "It names the total.", standing: "accepted" },
                examples: [{ anchor: "a-sum", answers: [{ check, form: "a-for-of" }] }],
              },
            ],
          },
        },
      ],
    });

    const examples = content.examplesOfForm({ check, form: "a-for-of" });

    expect(examples).toEqual([
      { recipe: { ruleSet: TOOL_RULE_SET, name: "map-over-rows" }, anchor: "a-for-of" },
      { recipe: { ruleSet: TOOL_RULE_SET, name: "reduce-to-a-total" }, anchor: "a-sum" },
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
                examples: [{ anchor: "a-for-of", answers: [{ check, form: "a-for-of" }] }],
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
      mechanism: "walker",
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
      mechanism: "walker",
    });

    expect(unheld).toEqual({
      outcome: "failed",
      error: {
        kind: "observed-check-unheld",
        observed: { ruleSet: acme, check: "loop-keyword#missing", mechanism: "walker" },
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
      mechanism: "eslint",
    });

    expect(unbound).toEqual({
      outcome: "failed",
      error: {
        kind: "engine-unbound",
        observed: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops", mechanism: "eslint" },
      },
    });
  });

  it("names only the address and mechanism of a miss, whatever else the observation carries", () => {
    const engines = createCheckEngines({ catalogues: [{ checks: [HONE_LOOPS] }] });
    const finding = {
      ruleSet: TOOL_RULE_SET,
      check: "loop-keyword#missing",
      mechanism: "walker",
      file: "src/a.ts",
      anchor: { line: 3, column: 0 },
      snippet: "for (const each of items) {",
    } as const;

    const unheld = engines.checkOnEngine(finding);

    expect(unheld).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "observed-check-unheld",
        observed: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#missing", mechanism: "walker" },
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
      mechanism: "walker",
    });

    expect(team).toEqual({ outcome: "ok", value: held });
  });
});

describe("createHeldChecks", () => {
  it("holds each check with its own owner's symptom, apart from another owner's of the same name", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoopKeyword, acmeLoops } = createAcmeFixtures(acmeName.value);
    const catalogues = [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: { ...NO_CONTENT, symptoms: [HONE_LOOP_KEYWORD], checks: [HONE_LOOPS] },
      },
      {
        ruleSet: acme,
        catalogue: { ...NO_CONTENT, symptoms: [acmeLoopKeyword], checks: [acmeLoops] },
      },
    ];

    const held = createHeldChecks({ catalogues });

    expect(held).toEqual({
      outcome: "ok",
      value: [
        { ...HONE_LOOPS, heldSymptom: HONE_LOOP_KEYWORD },
        { ...acmeLoops, heldSymptom: acmeLoopKeyword },
      ],
    });
  });

  it("fails naming the symptom a check names that no catalogue holds", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoopKeyword, acmeLoops } = createAcmeFixtures(acmeName.value);
    const catalogues = [
      {
        ruleSet: acme,
        catalogue: { ...NO_CONTENT, symptoms: [HONE_LOOP_KEYWORD], checks: [acmeLoops] },
      },
    ];

    const held = createHeldChecks({ catalogues });

    expect(held).toEqual({
      outcome: "failed",
      error: { kind: "symptom-unheld", symptom: acmeLoopKeyword },
    });
  });
});

describe("createHeldCheckContent", () => {
  it("finds each check by its owner's address, held with its own owner's symptom", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoopKeyword, acmeLoops } = createAcmeFixtures(acmeName.value);
    const catalogues = [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: { ...NO_CONTENT, symptoms: [HONE_LOOP_KEYWORD], checks: [HONE_LOOPS] },
      },
      {
        ruleSet: acme,
        catalogue: { ...NO_CONTENT, symptoms: [acmeLoopKeyword], checks: [acmeLoops] },
      },
    ];
    const content = createHeldCheckContent({ catalogues });
    assert(content.outcome === "ok");

    const found = content.value.check(acmeLoops);

    expect(found).toEqual({ outcome: "ok", value: { ...acmeLoops, heldSymptom: acmeLoopKeyword } });
  });

  it("finds no check its catalogues do not hold", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acmeLoops } = createAcmeFixtures(acmeName.value);
    const catalogues = [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: { ...NO_CONTENT, symptoms: [HONE_LOOP_KEYWORD], checks: [HONE_LOOPS] },
      },
    ];
    const content = createHeldCheckContent({ catalogues });
    assert(content.outcome === "ok");

    const found = content.value.check(acmeLoops);

    expect(found).toEqual({ outcome: "failed", error: { kind: "check-unheld", check: acmeLoops } });
  });

  it("fails naming the symptom a check names that no catalogue holds", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoopKeyword, acmeLoops } = createAcmeFixtures(acmeName.value);
    const catalogues = [
      {
        ruleSet: acme,
        catalogue: { ...NO_CONTENT, symptoms: [HONE_LOOP_KEYWORD], checks: [acmeLoops] },
      },
    ];

    const content = createHeldCheckContent({ catalogues });

    expect(content).toEqual({
      outcome: "failed",
      error: { kind: "symptom-unheld", symptom: acmeLoopKeyword },
    });
  });
});

describe("mapChecksToHeldChecks", () => {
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

describe("listCheckAddresses", () => {
  it("lists the address text of every check of every catalogue, in the order the catalogues and their checks come", () => {
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const { acme, acmeLoops } = createAcmeFixtures(acmeName.value);
    const catalogues = [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: {
          ...NO_CONTENT,
          checks: [HONE_LOOPS, { ...HONE_LOOPS, name: "test-body" }],
        },
      },
      {
        ruleSet: acme,
        catalogue: { ...NO_CONTENT, checks: [{ ...acmeLoops, name: "for-of" }] },
      },
    ];

    const addresses = listCheckAddresses({ catalogues });

    expect(addresses).toEqual([
      "loop-keyword#loops",
      "loop-keyword#test-body",
      "loop-keyword#for-of",
    ]);
  });
});
