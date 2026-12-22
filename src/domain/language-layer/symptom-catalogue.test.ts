import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import {
  TODAYS_RECORD_FORMATS,
  type Case,
  type Check,
  type Pointed,
  type Principle,
  type Rule,
  type Symptom,
  mapCheckToAddress,
  mapContentToCatalogue,
  mapOwesToPointAddress,
  mapPointsToNames,
  mapSymptomToAddress,
  mapSymptomToAuthorisation,
  type AuthorisedLocationKind,
  type UnboundRecordKind,
} from "./symptom-catalogue.ts";

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const STRAIGHT_THROUGH_TESTS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "straight-through-tests",
  title: "Straight-through tests",
  principle: { ruleSet: TOOL_RULE_SET, name: "tests-are-ours", title: "Tests are ours" },
  standing: "accepted",
};

const MAKES_A_NEW_VALUE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "makes-a-new-value-from-what-it-has",
  title: "Makes a new value from what it has",
  standing: "accepted",
  owes: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
};

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const REBINDING: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "rebinding",
  title: "Rebinding",
  seen: "A `let` assigned again.",
  mayIndicate: [
    { case: MAKES_A_NEW_VALUE, points: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }] },
  ],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

describe("mapContentToCatalogue", () => {
  it("holds no catalogue when no content is held", () => {
    const catalogue = mapContentToCatalogue({ holding: { held: "none" }, checks: [] });

    expect(catalogue).toEqual({ held: "none" });
  });

  it("holds the content with the bound checks given", () => {
    const content = {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [],
      reviewOnlyChecks: [],
      checks: [
        {
          name: "clock-sources",
          symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
          page: "date-used-directly/clock-sources.md",
          forms: [],
          findingSpecifics: [],
        },
      ],
      namedBans: [],
    };

    const catalogue = mapContentToCatalogue({
      holding: { held: "catalogue", content },
      checks: [
        {
          name: "clock-sources",
          symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
          page: "date-used-directly/clock-sources.md",
          forms: [],
          findingSpecifics: [],
          engines: [{ name: "walker" }],
        },
      ],
    });

    expect(catalogue).toEqual({
      held: "catalogue",
      catalogue: {
        principles: [],
        rules: [],
        cases: [],
        recipes: [],
        recordKinds: [],
        symptoms: [],
        reviewOnlyChecks: [],
        checks: [
          {
            name: "clock-sources",
            symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
            page: "date-used-directly/clock-sources.md",
            forms: [],
            findingSpecifics: [],
            engines: [{ name: "walker" }],
          },
        ],
        namedBans: [],
      },
    });
  });
});

describe("mapPointsToNames", () => {
  it("names each rule and principle pointed at once, by its owned name, in the order they are first pointed at", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const teamPrinciple: Principle = { ...NO_HIDDEN_EFFECTS, ruleSet: { name: acme.value } };

    const names = mapPointsToNames({
      points: [
        { kind: "principle", principle: NO_HIDDEN_EFFECTS },
        { kind: "rule", rule: STRAIGHT_THROUGH_TESTS },
        { kind: "principle", principle: teamPrinciple },
        { kind: "principle", principle: NO_HIDDEN_EFFECTS },
      ],
    });

    expect(names).toEqual([
      "no-hidden-effects",
      "straight-through-tests",
      "acme/no-hidden-effects",
    ]);
  });
});

describe("mapOwesToPointAddress", () => {
  it.each([
    {
      owes: "straight-through-tests",
      expected: { kind: "rule", ruleSet: TOOL_RULE_SET, name: "straight-through-tests" },
    },
    {
      owes: "no-hidden-effects",
      expected: { kind: "principle", ruleSet: TOOL_RULE_SET, name: "no-hidden-effects" },
    },
    { owes: "declared-not-asserted", expected: undefined },
  ])("gives $expected for owes $owes", ({ owes, expected }) => {
    const points: readonly Pointed[] = [
      { kind: "principle", principle: NO_HIDDEN_EFFECTS },
      { kind: "rule", rule: STRAIGHT_THROUGH_TESTS },
    ];

    const address = mapOwesToPointAddress({ points, owes });

    expect(address).toEqual(expected);
  });
});

describe("mapSymptomToAuthorisation", () => {
  it("gives no correct use for a symptom no authorised location answers", () => {
    const debt: UnboundRecordKind = {
      name: "debt",
      title: "Debt",
      phrase: "debt",
      todaysFormat: "file-carve-out",
    };

    const authorisation = mapSymptomToAuthorisation({
      symptom: { ...REBINDING, correctUses: [{ situation: "a migration", kind: debt }] },
    });

    expect(authorisation).toEqual({ authorised: "no-correct-use" });
  });

  it("binds no specific for an authorised-location correct use that binds nothing more than check and file", () => {
    const authorisation = mapSymptomToAuthorisation({
      symptom: {
        ...REBINDING,
        correctUses: [{ situation: "a test", kind: AUTHORISED_LOCATION, binds: [] }],
      },
    });

    expect(authorisation).toEqual({ authorised: "binds", specifics: [] });
  });

  it("binds each specific its authorised-location correct use binds", () => {
    const authorisation = mapSymptomToAuthorisation({
      symptom: {
        ...REBINDING,
        correctUses: [
          {
            situation: "the adapter",
            kind: AUTHORISED_LOCATION,
            binds: ["outside-party", "target-type"],
          },
        ],
      },
    });

    expect(authorisation).toEqual({
      authorised: "binds",
      specifics: ["outside-party", "target-type"],
    });
  });
});

describe("mapSymptomToAddress", () => {
  it("keeps only the rule set and name of a symptom", () => {
    const symptom: Symptom = {
      ruleSet: TOOL_RULE_SET,
      name: "loop-keyword",
      title: "Loop keyword",
      seen: "`for` or `while`.",
      mayIndicate: [],
      breachUsuallySits: "in the unit",
      recipes: [],
      correctUses: [],
    };

    const address = mapSymptomToAddress({ symptom });

    expect(address).toEqual({ ruleSet: TOOL_RULE_SET, name: "loop-keyword" });
  });
});

describe("mapCheckToAddress", () => {
  it("keeps only the name of a check and the address of its symptom", () => {
    const check: Check = {
      name: "for-of",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/for-of.md",
      forms: [],
      findingSpecifics: [],
      engines: [{ name: "walker" }],
    };

    const address = mapCheckToAddress({ check });

    expect(address).toEqual({
      name: "for-of",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    });
  });

  it("keeps only the address of a check's symptom when the check carries the whole symptom", () => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "loop-keyword", title: "Loop keyword" };
    const check: Check = {
      name: "for-of",
      symptom,
      page: "loop-keyword/for-of.md",
      forms: [],
      findingSpecifics: [],
      engines: [{ name: "walker" }],
    };

    const address = mapCheckToAddress({ check });

    expect(address).toEqual({
      name: "for-of",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    });
  });
});

it("lists the formats a symptom's records take today", () => {
  expect(TODAYS_RECORD_FORMATS).toEqual(["authorised-location", "file-carve-out", "none-yet"]);
});
