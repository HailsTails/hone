import { assert, describe, expect, it } from "vitest";

import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { createClauseAddress } from "../rule-set/create-clause-address.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { everyOk } from "../settings/every-ok.ts";
import {
  type Case,
  type Check,
  type Pointed,
  type Principle,
  type Recipe,
  type Rule,
  type Symptom,
  type SymptomCatalogue,
  mapCheckToAddress,
  mapContentToCatalogue,
  mapOwesToPointAddress,
  mapPointsToNames,
  mapSymptomToAddress,
  mapSymptomToAuthorisation,
  symptomReadingOf,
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

const CHECKS_A_VALUE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "checks-a-value-that-may-be-one-of-several-outcomes",
  title: "Checks a value that may be one of several outcomes",
  standing: "accepted",
  owes: [{ kind: "rule", rule: STRAIGHT_THROUGH_TESTS }],
};

const MAKES_A_NEW_VALUE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "makes-a-new-value-from-what-it-has",
  title: "Makes a new value from what it has",
  standing: "accepted",
  owes: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
};

const ASSERT_TO_NARROW: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "assert-to-narrow",
  title: "Assert to narrow",
  standing: "accepted",
  reason: { text: '"it narrows the type"', standing: "accepted" },
};

const RESULT_UNION: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "result-union",
  title: "Result union",
  standing: "accepted",
  reason: { text: '"it makes the output clear"', standing: "accepted" },
};

const DEBT: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const BRANCH_IN_A_TEST: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "branch-in-a-test",
  title: "Branch in a test",
  seen: "`if` in a test file.",
  mayIndicate: [{ case: CHECKS_A_VALUE, points: [{ kind: "rule", rule: STRAIGHT_THROUGH_TESTS }] }],
  breachUsuallySits: "in the unit's output type",
  recipes: [ASSERT_TO_NARROW],
  correctUses: [],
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

const createCatalogue = (addresses: {
  readonly parameterReassignment: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly resultFailures: ClauseAddress;
  readonly piiRedaction: ClauseAddress;
}): SymptomCatalogue => ({
  principles: [NO_HIDDEN_EFFECTS],
  rules: [STRAIGHT_THROUGH_TESTS],
  cases: [CHECKS_A_VALUE, MAKES_A_NEW_VALUE],
  recipes: [ASSERT_TO_NARROW, RESULT_UNION],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [BRANCH_IN_A_TEST, REBINDING],
  clauses: [
    {
      clause: addresses.parameterReassignment,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
    {
      clause: addresses.testBodyLogic,
      sight: {
        kind: "symptom-by-form",
        forms: [
          {
            form: "branching-with-if",
            symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
          },
          { form: "a-let", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
        ],
      },
    },
    {
      clause: addresses.resultFailures,
      sight: {
        kind: "method",
        recipe: RESULT_UNION,
        outcomeSeenBy: [{ ruleSet: TOOL_RULE_SET, name: "rebinding" }],
      },
    },
    {
      clause: addresses.piiRedaction,
      sight: { kind: "outside-the-cases" },
    },
  ],
  checks: [],
  namedBans: [],
});

describe("symptomReadingOf", () => {
  it.each([
    {
      name: "names the one symptom a clause sees",
      address: "CD-44#parameter-reassignment",
      remedied: {},
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
    {
      name: "names the symptom of the form a by-form clause's finding gives as its form",
      address: "CD-27#test-body-logic",
      remedied: { remedy: { fix: "write one test per case", form: "branching-with-if" } },
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" } },
    },
    {
      name: "names another form's symptom for another section of the same clause",
      address: "CD-27#test-body-logic",
      remedied: { remedy: { fix: "write the values out", form: "a-let" } },
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
    {
      name: "is not in the catalogue for a by-form clause's form the catalogue does not list",
      address: "CD-27#test-body-logic",
      remedied: { remedy: { fix: "write it out", form: "a-new-form" } },
      reading: { reading: "not-in-catalogue" },
    },
    {
      name: "is not in the catalogue for a by-form clause's finding with no form",
      address: "CD-27#test-body-logic",
      remedied: {},
      reading: { reading: "not-in-catalogue" },
    },
    {
      name: "sees no symptom for a clause that demands a method",
      address: "CD-9#result-failures",
      remedied: {},
      reading: { reading: "sees-no-symptom" },
    },
    {
      name: "sees no symptom for a clause outside the cases",
      address: "CD-32#pii-redaction",
      remedied: {},
      reading: { reading: "sees-no-symptom" },
    },
    {
      name: "is not in the catalogue for a clause the catalogue does not list",
      address: "CD-17#clock-sources",
      remedied: {},
      reading: { reading: "not-in-catalogue" },
    },
    {
      name: "is not in the catalogue for the same clause in a team's rule set",
      address: "team/CD-44#parameter-reassignment",
      remedied: {},
      reading: { reading: "not-in-catalogue" },
    },
  ] as const)("$name", ({ address, remedied, reading }) => {
    const listed = everyOk({
      entries: [
        "CD-44#parameter-reassignment",
        "CD-27#test-body-logic",
        "CD-9#result-failures",
        "CD-32#pii-redaction",
      ] as const,
      resolve: createClauseAddress,
    });
    assert(listed.outcome === "ok");
    const [parameterReassignment, testBodyLogic, resultFailures, piiRedaction] = listed.value;
    const catalogue = createCatalogue({
      parameterReassignment,
      testBodyLogic,
      resultFailures,
      piiRedaction,
    });
    const found = createClauseAddress(address);
    assert(found.outcome === "ok");

    const symptomReading = symptomReadingOf({
      catalogue,
      finding: { ...remedied, clause: found.value },
    });

    expect(symptomReading).toEqual(reading);
  });
});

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
      clauses: [],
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
        clauses: [],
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
    const authorisation = mapSymptomToAuthorisation({
      symptom: { ...REBINDING, correctUses: [{ situation: "a migration", kind: DEBT }] },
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
