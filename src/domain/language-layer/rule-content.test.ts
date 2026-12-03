import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { ruleSetNameOf } from "../rule-set/rule-set-name-of.ts";
import { createCheckEngines, createRuleContent, mapAddressToSymptom } from "./rule-content.ts";
import type { Check, Symptom } from "./symptom-catalogue.ts";

const ACME = { name: ruleSetNameOf("acme") };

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

const ACME_LOOP_KEYWORD: Symptom = {
  ruleSet: ACME,
  name: "loop-keyword",
  title: "Acme's loop keyword",
  seen: "`while`.",
  mayIndicate: [],
  breachUsuallySits: "in the loop",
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

const ACME_LOOPS: Check = {
  name: "loops",
  symptom: ACME_LOOP_KEYWORD,
  page: "team/loops.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }],
};

describe("mapAddressToSymptom", () => {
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

    const symptom = mapAddressToSymptom({
      content,
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    });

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

    const symptom = mapAddressToSymptom({
      content,
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    });

    expect(symptom).toEqual({
      outcome: "failed",
      error: {
        kind: "symptom-unheld",
        symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      },
    });
  });

  it("keeps apart a team's symptom and Hone's of the same name", () => {
    const content = createRuleContent({
      catalogues: [
        { ruleSet: TOOL_RULE_SET, catalogue: { ...NO_CONTENT, symptoms: [HONE_LOOP_KEYWORD] } },
        { ruleSet: ACME, catalogue: { ...NO_CONTENT, symptoms: [ACME_LOOP_KEYWORD] } },
      ],
    });

    const symptom = mapAddressToSymptom({
      content,
      symptom: { ruleSet: ACME, name: "loop-keyword" },
    });

    expect(symptom).toEqual({ outcome: "ok", value: ACME_LOOP_KEYWORD });
  });
});

describe("createRuleContent", () => {
  it("answers a check by its rule-set-qualified address and names one only another owner holds unheld", () => {
    const acme = { name: ruleSetNameOf("acme") };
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
    const acme = { name: ruleSetNameOf("acme") };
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
    const acme = { name: ruleSetNameOf("acme") };
    const content = createRuleContent({
      catalogues: [
        {
          ruleSet: TOOL_RULE_SET,
          catalogue: {
            symptoms: [],
            checks: [],
            recipes: [],
            cases: [
              { name: "keeps-state", title: "Hone keeps state", standing: "accepted", owes: [] },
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
              { name: "keeps-state", title: "Acme keeps state", standing: "accepted", owes: [] },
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
        value: { name: "keeps-state", title: "Acme keeps state", standing: "accepted", owes: [] },
      },
      {
        outcome: "failed",
        error: { kind: "case-unheld", case: { ruleSet: TOOL_RULE_SET, name: "hides-state" } },
      },
    ]);
  });

  it("answers a named ban whatever its letter case and names another rule set's ban unheld", () => {
    const acme = { name: ruleSetNameOf("acme") };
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

describe("createCheckEngines", () => {
  it("answers a team's check on an engine it is bound to, apart from Hone's of the same name", () => {
    const engines = createCheckEngines({
      catalogues: [{ checks: [HONE_LOOPS] }, { checks: [ACME_LOOPS] }],
    });

    const team = engines.checkOnEngine({
      ruleSet: ACME,
      check: "loop-keyword#loops",
      engine: "walker",
    });

    expect(team).toEqual({ outcome: "ok", value: ACME_LOOPS });
  });

  it("names a check its owner does not hold unheld", () => {
    const engines = createCheckEngines({
      catalogues: [{ checks: [HONE_LOOPS] }, { checks: [ACME_LOOPS] }],
    });

    const unheld = engines.checkOnEngine({
      ruleSet: ACME,
      check: "loop-keyword#missing",
      engine: "walker",
    });

    expect(unheld).toEqual({
      outcome: "failed",
      error: {
        kind: "check-unheld",
        observed: { ruleSet: ACME, check: "loop-keyword#missing", engine: "walker" },
      },
    });
  });

  it("names an engine the check is not bound to unbound", () => {
    const engines = createCheckEngines({
      catalogues: [{ checks: [HONE_LOOPS] }, { checks: [ACME_LOOPS] }],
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
});
