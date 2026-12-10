import { describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { clauseIdOf } from "../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../rule-set/rule-set-name-of.ts";
import {
  type Case,
  type Check,
  type ClauseAndRemedy,
  type Principle,
  type Recipe,
  type Rule,
  type Symptom,
  type SymptomCatalogue,
  type SymptomReading,
  mapCheckToAddress,
  mapContentToCatalogue,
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

const CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [STRAIGHT_THROUGH_TESTS],
  cases: [CHECKS_A_VALUE, MAKES_A_NEW_VALUE],
  recipes: [ASSERT_TO_NARROW, RESULT_UNION],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [BRANCH_IN_A_TEST, REBINDING],
  clauses: [
    {
      clause: {
        ruleSet: TOOL_RULE_SET,
        discipline: disciplineIdOf("CD-44"),
        clause: clauseIdOf("parameter-reassignment"),
      },
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
    {
      clause: {
        ruleSet: TOOL_RULE_SET,
        discipline: disciplineIdOf("CD-27"),
        clause: clauseIdOf("test-body-logic"),
      },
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
      clause: {
        ruleSet: TOOL_RULE_SET,
        discipline: disciplineIdOf("CD-9"),
        clause: clauseIdOf("result-failures"),
      },
      sight: {
        kind: "method",
        recipe: RESULT_UNION,
        outcomeSeenBy: [{ ruleSet: TOOL_RULE_SET, name: "rebinding" }],
      },
    },
    {
      clause: {
        ruleSet: TOOL_RULE_SET,
        discipline: disciplineIdOf("CD-32"),
        clause: clauseIdOf("pii-redaction"),
      },
      sight: { kind: "outside-the-cases" },
    },
  ],
  checks: [],
  namedBans: [],
};

type ReadingRow = {
  readonly name: string;
  readonly finding: ClauseAndRemedy;
  readonly reading: SymptomReading;
};

describe("symptomReadingOf", () => {
  it.each<ReadingRow>([
    {
      name: "names the one symptom a clause sees",
      finding: {
        clause: {
          ruleSet: TOOL_RULE_SET,
          discipline: disciplineIdOf("CD-44"),
          clause: clauseIdOf("parameter-reassignment"),
        },
      },
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
    {
      name: "names the symptom of the form a by-form clause's finding gives as its form",
      finding: {
        clause: {
          ruleSet: TOOL_RULE_SET,
          discipline: disciplineIdOf("CD-27"),
          clause: clauseIdOf("test-body-logic"),
        },
        remedy: { fix: "write one test per case", form: "branching-with-if" },
      },
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" } },
    },
    {
      name: "names another form's symptom for another section of the same clause",
      finding: {
        clause: {
          ruleSet: TOOL_RULE_SET,
          discipline: disciplineIdOf("CD-27"),
          clause: clauseIdOf("test-body-logic"),
        },
        remedy: { fix: "write the values out", form: "a-let" },
      },
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
    {
      name: "is not in the catalogue for a by-form clause's form the catalogue does not list",
      finding: {
        clause: {
          ruleSet: TOOL_RULE_SET,
          discipline: disciplineIdOf("CD-27"),
          clause: clauseIdOf("test-body-logic"),
        },
        remedy: { fix: "write it out", form: "a-new-form" },
      },
      reading: { reading: "not-in-catalogue" },
    },
    {
      name: "is not in the catalogue for a by-form clause's finding with no form",
      finding: {
        clause: {
          ruleSet: TOOL_RULE_SET,
          discipline: disciplineIdOf("CD-27"),
          clause: clauseIdOf("test-body-logic"),
        },
      },
      reading: { reading: "not-in-catalogue" },
    },
    {
      name: "sees no symptom for a clause that demands a method",
      finding: {
        clause: {
          ruleSet: TOOL_RULE_SET,
          discipline: disciplineIdOf("CD-9"),
          clause: clauseIdOf("result-failures"),
        },
      },
      reading: { reading: "sees-no-symptom" },
    },
    {
      name: "sees no symptom for a clause outside the cases",
      finding: {
        clause: {
          ruleSet: TOOL_RULE_SET,
          discipline: disciplineIdOf("CD-32"),
          clause: clauseIdOf("pii-redaction"),
        },
      },
      reading: { reading: "sees-no-symptom" },
    },
    {
      name: "is not in the catalogue for a clause the catalogue does not list",
      finding: {
        clause: {
          ruleSet: TOOL_RULE_SET,
          discipline: disciplineIdOf("CD-17"),
          clause: clauseIdOf("clock-sources"),
        },
      },
      reading: { reading: "not-in-catalogue" },
    },
    {
      name: "is not in the catalogue for the same clause in a team's rule set",
      finding: {
        clause: {
          ruleSet: { name: ruleSetNameOf("team") },
          discipline: disciplineIdOf("CD-44"),
          clause: clauseIdOf("parameter-reassignment"),
        },
      },
      reading: { reading: "not-in-catalogue" },
    },
  ])("$name", ({ finding, reading }) => {
    const symptomReading = symptomReadingOf({ catalogue: CATALOGUE, finding });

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
    const teamPrinciple: Principle = {
      ...NO_HIDDEN_EFFECTS,
      ruleSet: { name: ruleSetNameOf("acme") },
    };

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
});
