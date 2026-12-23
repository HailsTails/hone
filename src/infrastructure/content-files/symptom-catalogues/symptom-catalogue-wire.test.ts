import { assert, describe, expect, it } from "vitest";

import {
  RECORD_KIND_NAMES,
  SEEN_BY_KINDS,
} from "../../../domain/language-layer/authored-item-types.ts";
import type {
  Case,
  Principle,
  Recipe,
  Rule,
  Symptom,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import {
  recordKindNameSchema,
  seenBySchema,
  catalogueFileSchema,
  mapCatalogueFileToContent,
  catalogueContentOf,
} from "./symptom-catalogue-wire.ts";

const RECORD_KINDS_DOCUMENT = [
  {
    name: "authorised-location",
    title: "Authorised location",
    phrase: "an authorised location",
    todaysFormat: "authorised-location",
  },
  { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
];

const DOCUMENT = {
  version: 1,
  principles: [{ name: "no-hidden-effects", title: "No hidden effects" }],
  rules: [
    {
      name: "doer-or-orchestrator",
      title: "Doer or orchestrator",
      principle: "no-hidden-effects",
      standing: "accepted",
    },
  ],
  cases: [
    {
      name: "makes-a-new-value-from-what-it-has",
      title: "Makes a new value from what it has",
      standing: "accepted",
      owes: [{ principle: "no-hidden-effects" }],
    },
    {
      name: "coordinates-other-units",
      title: "Coordinates other units",
      standing: "proposed",
      owes: [{ principle: "no-hidden-effects" }, { rule: "doer-or-orchestrator" }],
    },
  ],
  recipes: [
    {
      name: "functional-iteration",
      title: "Functional iteration",
      serves: [{ rule: "doer-or-orchestrator" }],
      standing: "accepted",
      reason: { text: '"For of mutates by its nature."', standing: "proposed" },
    },
  ],
  recordKinds: RECORD_KINDS_DOCUMENT,
  symptoms: [
    {
      name: "loop-keyword",
      title: "Loop keyword",
      group: "Effects and state",
      seen: "`for` or `while`.",
      mayIndicate: [
        {
          case: "makes-a-new-value-from-what-it-has",
          points: [{ principle: "no-hidden-effects" }],
        },
        {
          case: "coordinates-other-units",
          quote: "functions are doers or are orchestrator",
          points: [{ rule: "doer-or-orchestrator" }],
        },
      ],
      breachUsuallySits: "in the unit",
      seenBy: ["syntax"],
      reports: "seen",
      recipes: ["functional-iteration"],
      correctUses: [
        {
          situation: "draining a stream",
          kind: "authorised-location",
          at: "in its source's adapter",
        },
        { situation: "a known stream", kind: "debt" },
      ],
    },
  ],
  clauses: [
    { clause: "CD-15#loops", sight: { kind: "one-symptom", symptom: "loop-keyword" } },
    {
      clause: "CD-27#test-body-logic",
      sight: { kind: "symptom-by-form", forms: [{ form: "a-let", symptom: "loop-keyword" }] },
    },
    {
      clause: "CD-9#result-failures",
      sight: { kind: "method", recipe: "functional-iteration", outcomeSeenBy: ["loop-keyword"] },
    },
    { clause: "CD-32#pii-redaction", sight: { kind: "outside-the-cases" } },
  ],
  checks: [
    { symptom: "loop-keyword", name: "loops", clause: "CD-15#loops" },
    {
      symptom: "loop-keyword",
      name: "test-body",
      clause: "CD-27#test-body-logic",
      forms: ["a-let"],
      fixes: { "a-let": "Keep the values fixed." },
    },
  ],
  namedBans: [{ outsideDependency: "lodash" }],
};

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: NO_HIDDEN_EFFECTS,
  standing: "accepted",
};

const MAKES_A_NEW_VALUE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "makes-a-new-value-from-what-it-has",
  title: "Makes a new value from what it has",
  standing: "accepted",
  owes: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
};

const COORDINATES_OTHER_UNITS: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "coordinates-other-units",
  title: "Coordinates other units",
  standing: "proposed",
  owes: [
    { kind: "principle", principle: NO_HIDDEN_EFFECTS },
    { kind: "rule", rule: DOER_OR_ORCHESTRATOR },
  ],
};

const FUNCTIONAL_ITERATION: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "functional-iteration",
  title: "Functional iteration",
  standing: "accepted",
  reason: { text: '"For of mutates by its nature."', standing: "proposed" },
};

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const DEBT: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const LOOP_KEYWORD: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [
    { case: MAKES_A_NEW_VALUE, points: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }] },
    { case: COORDINATES_OTHER_UNITS, points: [{ kind: "rule", rule: DOER_OR_ORCHESTRATOR }] },
  ],
  breachUsuallySits: "in the unit",
  recipes: [FUNCTIONAL_ITERATION],
  correctUses: [
    {
      situation: "draining a stream",
      kind: AUTHORISED_LOCATION,
      at: "in its source's adapter",
      binds: [],
    },
    { situation: "a known stream", kind: DEBT },
  ],
};

const EMPTY_DOCUMENT = {
  version: 1,
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: RECORD_KINDS_DOCUMENT,
  symptoms: [],
  clauses: [],
  checks: [],
  namedBans: [],
};

const PRINCIPLES_DOCUMENT = [
  { name: "no-hidden-effects", title: "No hidden effects" },
  { name: "one-place-decides", title: "One place decides" },
];

const CASE_DOCUMENT = {
  name: "checks-conditions-before-its-work",
  title: "Checks conditions before its work",
  standing: "accepted",
  owes: [{ principle: "one-place-decides" }],
};

const SYMPTOM_DOCUMENT = {
  name: "work-inside-a-condition",
  title: "Work inside a condition",
  group: "Unit shape",
  seen: "An `if` inside another `if`.",
  mayIndicate: [
    { case: "checks-conditions-before-its-work", points: [{ principle: "one-place-decides" }] },
  ],
  breachUsuallySits: "in the unit's questions",
  seenBy: ["syntax", "types"],
  recipes: [],
  correctUses: [],
};

const SYMPTOM_HOLDING_DOCUMENT = {
  ...EMPTY_DOCUMENT,
  principles: PRINCIPLES_DOCUMENT,
  cases: [CASE_DOCUMENT],
  symptoms: [SYMPTOM_DOCUMENT],
  clauses: [
    {
      clause: "CD-42#useless-else",
      sight: { kind: "one-symptom", symptom: "work-inside-a-condition" },
    },
  ],
};

type RefusalRow = {
  readonly name: string;
  readonly document: ReadonlyJsonValue;
  readonly refusal: string;
};

const ONE_PLACE_DECIDES: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "one-place-decides",
  title: "One place decides",
};
const CHECKS_CONDITIONS_BEFORE_ITS_WORK: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "checks-conditions-before-its-work",
  title: "Checks conditions before its work",
  standing: "accepted",
  owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
};

const WORK_INSIDE_A_CONDITION: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "work-inside-a-condition",
  title: "Work inside a condition",
  seen: "An `if` inside another `if`.",
  mayIndicate: [
    {
      case: CHECKS_CONDITIONS_BEFORE_ITS_WORK,
      points: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
    },
  ],
  breachUsuallySits: "in the unit's questions",
  recipes: [],
  correctUses: [],
};

const LOOPS_CHECK = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  forms: [],
  findingSpecifics: [],
};

const LOOP_TEST_BODY_CHECK = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/test-body.md",
  forms: [{ name: "a-let", fix: "Keep the values fixed." }],
  findingSpecifics: [],
};

const EMPTY_CATALOGUE_CONTENT = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

const HELD_CONTENT = {
  ...EMPTY_CATALOGUE_CONTENT,
  principles: [NO_HIDDEN_EFFECTS, ONE_PLACE_DECIDES],
  cases: [CHECKS_CONDITIONS_BEFORE_ITS_WORK],
};

describe("catalogueContentOf", () => {
  it("gives each principle, rule, case, symptom and recipe the rule set it was read for", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const acme = { name: acmeRuleSet.value };
    const recipe = { ...FUNCTIONAL_ITERATION, ruleSet: acme };
    const principle = { ...NO_HIDDEN_EFFECTS, ruleSet: acme };
    const rule = { ...DOER_OR_ORCHESTRATOR, ruleSet: acme, principle };
    const makesANewValue: Case = {
      ...MAKES_A_NEW_VALUE,
      ruleSet: acme,
      owes: [{ kind: "principle", principle }],
    };
    const coordinatesOtherUnits: Case = {
      ...COORDINATES_OTHER_UNITS,
      ruleSet: acme,
      owes: [
        { kind: "principle", principle },
        { kind: "rule", rule },
      ],
    };

    const content = catalogueContentOf({
      ruleSet: acme,
      document: { ...DOCUMENT, clauses: [], checks: [] },
    });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        ...EMPTY_CATALOGUE_CONTENT,
        principles: [principle],
        rules: [rule],
        cases: [makesANewValue, coordinatesOtherUnits],
        recipes: [recipe],
        symptoms: [
          {
            ...LOOP_KEYWORD,
            ruleSet: acme,
            mayIndicate: [
              { case: makesANewValue, points: [{ kind: "principle", principle }] },
              { case: coordinatesOtherUnits, points: [{ kind: "rule", rule }] },
            ],
            recipes: [recipe],
          },
        ],
        namedBans: [{ outsideDependency: "lodash" }],
      },
    });
  });

  it("keeps a recipe's examples, each naming the checks it answers by address", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ruleSet = { name: acme.value };
    const check = { name: "useless-else", symptom: { ruleSet, name: "work-inside-a-condition" } };
    const written = [{ check: "work-inside-a-condition#useless-else", form: "an-else" }];
    const answers = [{ check, form: "an-else" }];
    const principle = { ...ONE_PLACE_DECIDES, ruleSet };
    const reason = { text: '"it reads flat"', standing: "accepted" };
    const guardClauses = { name: "guard-clauses", title: "Guard clauses", reason };
    const document = {
      ...SYMPTOM_HOLDING_DOCUMENT,
      clauses: [],
      recipes: [
        {
          ...guardClauses,
          standing: "accepted",
          serves: [{ principle: "no-hidden-effects" }, { principle: "one-place-decides" }],
          examples: [{ name: "an-else", title: "An else", answers: written }],
        },
      ],
      checks: [{ symptom: "work-inside-a-condition", name: "useless-else" }],
    };
    const checksConditions: Case = {
      ...CHECKS_CONDITIONS_BEFORE_ITS_WORK,
      ruleSet,
      owes: [{ kind: "principle", principle }],
    };

    const content = catalogueContentOf({ ruleSet, document });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        ...EMPTY_CATALOGUE_CONTENT,
        principles: [{ ...NO_HIDDEN_EFFECTS, ruleSet }, principle],
        cases: [checksConditions],
        symptoms: [
          {
            ...WORK_INSIDE_A_CONDITION,
            ruleSet,
            mayIndicate: [{ case: checksConditions, points: [{ kind: "principle", principle }] }],
          },
        ],
        checks: [
          {
            ...check,
            page: "work-inside-a-condition/useless-else.md",
            forms: [],
            findingSpecifics: [],
          },
        ],
        recipes: [
          {
            ...guardClauses,
            standing: "accepted",
            ruleSet,
            examples: [{ name: "an-else", page: "guard-clauses/an-else.md", answers }],
          },
        ],
      },
    });
  });

  it("keeps what an authorised-location correct use binds and the specifics a check's findings report", () => {
    const document = {
      ...EMPTY_DOCUMENT,
      principles: [{ name: "one-place-decides", title: "One place decides" }],
      cases: [CASE_DOCUMENT],
      symptoms: [
        {
          ...SYMPTOM_DOCUMENT,
          correctUses: [
            { situation: "the adapter", kind: "authorised-location", binds: ["outside-party"] },
          ],
        },
      ],
      clauses: [
        {
          clause: "CD-42#useless-else",
          sight: { kind: "one-symptom", symptom: "work-inside-a-condition" },
        },
      ],
      checks: [
        {
          symptom: "work-inside-a-condition",
          name: "useless-else",
          clause: "CD-42#useless-else",
          findingSpecifics: ["outside-party"],
        },
      ],
    };

    const content = catalogueContentOf({ ruleSet: TOOL_RULE_SET, document });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        principles: [ONE_PLACE_DECIDES],
        rules: [],
        cases: [CHECKS_CONDITIONS_BEFORE_ITS_WORK],
        recipes: [],
        recordKinds: [AUTHORISED_LOCATION, DEBT],
        symptoms: [
          {
            ...WORK_INSIDE_A_CONDITION,
            correctUses: [
              { situation: "the adapter", kind: AUTHORISED_LOCATION, binds: ["outside-party"] },
            ],
          },
        ],
        reviewOnlyChecks: [],
        checks: [
          {
            name: "useless-else",
            symptom: { ruleSet: TOOL_RULE_SET, name: "work-inside-a-condition" },
            page: "work-inside-a-condition/useless-else.md",
            forms: [],
            findingSpecifics: ["outside-party"],
          },
        ],
        namedBans: [],
      },
    });
  });

  it("resolves the principles, rules, cases and recipes a document names", () => {
    const document = { ...DOCUMENT, symptoms: [], clauses: [], checks: [], namedBans: [] };

    const content = catalogueContentOf({ ruleSet: TOOL_RULE_SET, document });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        principles: [NO_HIDDEN_EFFECTS],
        rules: [DOER_OR_ORCHESTRATOR],
        cases: [MAKES_A_NEW_VALUE, COORDINATES_OTHER_UNITS],
        recipes: [FUNCTIONAL_ITERATION],
        recordKinds: [AUTHORISED_LOCATION, DEBT],
        symptoms: [],
        reviewOnlyChecks: [],
        checks: [],
        namedBans: [],
      },
    });
  });

  it("resolves a symptom's cases, points, recipes and correct uses to the entries they name", () => {
    const document = { ...DOCUMENT, clauses: [], checks: [], namedBans: [] };

    const content = catalogueContentOf({ ruleSet: TOOL_RULE_SET, document });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        principles: [NO_HIDDEN_EFFECTS],
        rules: [DOER_OR_ORCHESTRATOR],
        cases: [MAKES_A_NEW_VALUE, COORDINATES_OTHER_UNITS],
        recipes: [FUNCTIONAL_ITERATION],
        recordKinds: [AUTHORISED_LOCATION, DEBT],
        symptoms: [LOOP_KEYWORD],
        reviewOnlyChecks: [],
        checks: [],
        namedBans: [],
      },
    });
  });

  it("lists each symptom a clause no check names sees as a review-only check, by the clause's sight", () => {
    const document = { ...DOCUMENT, checks: [], namedBans: [] };

    const content = catalogueContentOf({ ruleSet: TOOL_RULE_SET, document });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        principles: [NO_HIDDEN_EFFECTS],
        rules: [DOER_OR_ORCHESTRATOR],
        cases: [MAKES_A_NEW_VALUE, COORDINATES_OTHER_UNITS],
        recipes: [FUNCTIONAL_ITERATION],
        recordKinds: [AUTHORISED_LOCATION, DEBT],
        symptoms: [LOOP_KEYWORD],
        reviewOnlyChecks: [
          "loop-keyword#loops",
          "loop-keyword#test-body-logic",
          "loop-keyword#result-failures",
        ],
        checks: [],
        namedBans: [],
      },
    });
  });

  it("resolves each check to its symptom, with the forms the document gives it, and lists no review-only check for a clause a check names", () => {
    const [loops, testBody] = DOCUMENT.clauses;
    const document = { ...DOCUMENT, clauses: [loops, testBody], namedBans: [] };

    const content = catalogueContentOf({ ruleSet: TOOL_RULE_SET, document });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        principles: [NO_HIDDEN_EFFECTS],
        rules: [DOER_OR_ORCHESTRATOR],
        cases: [MAKES_A_NEW_VALUE, COORDINATES_OTHER_UNITS],
        recipes: [FUNCTIONAL_ITERATION],
        recordKinds: [AUTHORISED_LOCATION, DEBT],
        symptoms: [LOOP_KEYWORD],
        reviewOnlyChecks: [],
        checks: [LOOPS_CHECK, LOOP_TEST_BODY_CHECK],
        namedBans: [],
      },
    });
  });

  it("reads each named ban as the outside dependency it bans", () => {
    const document = { ...EMPTY_DOCUMENT, namedBans: [{ outsideDependency: "lodash" }] };

    const content = catalogueContentOf({ ruleSet: TOOL_RULE_SET, document });

    expect(content).toEqual({
      outcome: "ok",
      value: { ...EMPTY_CATALOGUE_CONTENT, namedBans: [{ outsideDependency: "lodash" }] },
    });
  });

  it("reads a symptom's breach facts and a check's margin facts as page facts, keeping them off the catalogue", () => {
    const [symptom] = DOCUMENT.symptoms;

    const content = catalogueContentOf({
      ruleSet: TOOL_RULE_SET,
      document: {
        ...DOCUMENT,
        symptoms: [
          {
            ...symptom,
            howItIsSeen: "syntax.",
            breachACheckCouldName: "the unit.",
            toNameTheBreach: "the call graph.",
          },
        ],
        checks: [
          {
            symptom: "loop-keyword",
            name: "loops",
            clause: "CD-15#loops",
            flagsBeyondTheSymptom: "`for await`.",
            misses: "recursion.",
            settingsTracedTo: "none.",
          },
          {
            symptom: "loop-keyword",
            name: "test-body",
            clause: "CD-27#test-body-logic",
            forms: ["a-let"],
            fixes: { "a-let": "Keep the values fixed." },
          },
        ],
      },
    });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        principles: [NO_HIDDEN_EFFECTS],
        rules: [DOER_OR_ORCHESTRATOR],
        cases: [MAKES_A_NEW_VALUE, COORDINATES_OTHER_UNITS],
        recipes: [FUNCTIONAL_ITERATION],
        recordKinds: [AUTHORISED_LOCATION, DEBT],
        symptoms: [LOOP_KEYWORD],
        reviewOnlyChecks: ["loop-keyword#result-failures"],
        checks: [LOOPS_CHECK, LOOP_TEST_BODY_CHECK],
        namedBans: [{ outsideDependency: "lodash" }],
      },
    });
  });

  it("gives each check on a clause the forms the document gives it, and lists no review-only check for that clause", () => {
    const workInside = { ruleSet: TOOL_RULE_SET, name: "work-inside-a-condition" };
    const rebindingRef = { ruleSet: TOOL_RULE_SET, name: "rebinding" };
    const clauseText = "CD-27#test-body-logic";
    const forms = [
      { form: "branching-with-if", symptom: "work-inside-a-condition" },
      { form: "a-let", symptom: "rebinding" },
      { form: "a-ternary", symptom: "work-inside-a-condition" },
    ];

    const content = catalogueContentOf({
      ruleSet: TOOL_RULE_SET,
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [SYMPTOM_DOCUMENT, { ...SYMPTOM_DOCUMENT, name: "rebinding" }],
        clauses: [{ clause: clauseText, sight: { kind: "symptom-by-form", forms } }],
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "test-body",
            clause: clauseText,
            forms: ["branching-with-if", "a-ternary"],
            fixes: {
              "branching-with-if": "Give each outcome its own test.",
              "a-ternary": "State each case's value.",
            },
          },
          {
            symptom: "rebinding",
            name: "test-body",
            clause: clauseText,
            forms: ["a-let"],
            fixes: { "a-let": "Keep the values fixed." },
          },
        ],
      },
    });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        ...HELD_CONTENT,
        symptoms: [WORK_INSIDE_A_CONDITION, { ...WORK_INSIDE_A_CONDITION, name: "rebinding" }],
        reviewOnlyChecks: [],
        checks: [
          {
            name: "test-body",
            symptom: workInside,
            page: "work-inside-a-condition/test-body.md",
            forms: [
              { name: "branching-with-if", fix: "Give each outcome its own test." },
              { name: "a-ternary", fix: "State each case's value." },
            ],
            findingSpecifics: [],
          },
          {
            name: "test-body",
            symptom: rebindingRef,
            page: "rebinding/test-body.md",
            forms: [{ name: "a-let", fix: "Keep the values fixed." }],
            findingSpecifics: [],
          },
        ],
      },
    });
  });

  it("gives each check that sits on no clause the forms the document gives it", () => {
    const content = catalogueContentOf({
      ruleSet: TOOL_RULE_SET,
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        clauses: [],
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "passed-on",
            forms: ["a-let-passed-on"],
            fixes: { "a-let-passed-on": "Give the double a fixed answer." },
          },
          { symptom: "work-inside-a-condition", name: "try-block" },
        ],
      },
    });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        ...HELD_CONTENT,
        symptoms: [WORK_INSIDE_A_CONDITION],
        checks: [
          {
            name: "passed-on",
            symptom: { ruleSet: TOOL_RULE_SET, name: "work-inside-a-condition" },
            page: "work-inside-a-condition/passed-on.md",
            forms: [{ name: "a-let-passed-on", fix: "Give the double a fixed answer." }],
            findingSpecifics: [],
          },
          {
            name: "try-block",
            symptom: { ruleSet: TOOL_RULE_SET, name: "work-inside-a-condition" },
            page: "work-inside-a-condition/try-block.md",
            forms: [],
            findingSpecifics: [],
          },
        ],
      },
    });
  });

  it("reads the situation an indication of a case is about, and takes one case once in each situation", () => {
    const content = catalogueContentOf({
      ruleSet: TOOL_RULE_SET,
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        cases: [
          {
            ...CASE_DOCUMENT,
            owes: [{ principle: "one-place-decides" }, { principle: "no-hidden-effects" }],
          },
        ],
        symptoms: [
          {
            ...SYMPTOM_DOCUMENT,
            mayIndicate: [
              {
                case: "checks-conditions-before-its-work",
                points: [{ principle: "one-place-decides" }],
              },
              {
                case: "checks-conditions-before-its-work",
                situation: "in a test, a cast to build an input",
                points: [{ principle: "no-hidden-effects" }],
              },
            ],
          },
        ],
      },
    });

    const checksConditions: Case = {
      ...CHECKS_CONDITIONS_BEFORE_ITS_WORK,
      owes: [
        { kind: "principle", principle: ONE_PLACE_DECIDES },
        { kind: "principle", principle: NO_HIDDEN_EFFECTS },
      ],
    };

    expect(content).toEqual({
      outcome: "ok",
      value: {
        principles: [NO_HIDDEN_EFFECTS, ONE_PLACE_DECIDES],
        rules: [],
        cases: [checksConditions],
        recipes: [],
        recordKinds: [AUTHORISED_LOCATION, DEBT],
        symptoms: [
          {
            ...WORK_INSIDE_A_CONDITION,
            mayIndicate: [
              {
                case: checksConditions,
                points: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
              },
              {
                case: checksConditions,
                situation: "in a test, a cast to build an input",
                points: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
              },
            ],
          },
        ],
        reviewOnlyChecks: ["work-inside-a-condition#useless-else"],
        checks: [],
        namedBans: [],
      },
    });
  });

  it("reads a catalogue that holds only the record kinds every symptom takes", () => {
    const content = catalogueContentOf({ ruleSet: TOOL_RULE_SET, document: EMPTY_DOCUMENT });

    expect(content).toEqual({
      outcome: "ok",
      value: EMPTY_CATALOGUE_CONTENT,
    });
  });

  it.each<RefusalRow>([
    {
      name: "a name that is not lower-case and hyphenated",
      document: {
        ...EMPTY_DOCUMENT,
        principles: [{ name: "No hidden effects", title: "No hidden effects" }],
      },
      refusal: "✖ is not a lower-case hyphenated name\n  → at principles[0].name",
    },
    {
      name: "a principle listed twice",
      document: {
        ...EMPTY_DOCUMENT,
        principles: [
          { name: "no-hidden-effects", title: "No hidden effects" },
          { name: "no-hidden-effects", title: "No hidden effects" },
        ],
      },
      refusal: "✖ principles holds no-hidden-effects more than once",
    },
    {
      name: "a case listed twice",
      document: { ...SYMPTOM_HOLDING_DOCUMENT, cases: [CASE_DOCUMENT, CASE_DOCUMENT] },
      refusal: "✖ cases holds checks-conditions-before-its-work more than once",
    },
    {
      name: "an engine list on the catalogue",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        engines: [{ name: "eslint" }, { name: "eslint" }],
      },
      refusal: expect.stringContaining('"engines"'),
    },
    {
      name: "a clause listed twice",
      document: {
        ...EMPTY_DOCUMENT,
        clauses: [
          { clause: "CD-32#pii-redaction", sight: { kind: "outside-the-cases" } },
          { clause: "hone/CD-32#pii-redaction", sight: { kind: "outside-the-cases" } },
        ],
      },
      refusal: "✖ clauses holds CD-32#pii-redaction more than once",
    },
    {
      name: "a form listed twice for one clause",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        clauses: [
          {
            clause: "CD-27#test-body-logic",
            sight: {
              kind: "symptom-by-form",
              forms: [
                { form: "a-let", symptom: "work-inside-a-condition" },
                { form: "a-let", symptom: "work-inside-a-condition" },
              ],
            },
          },
        ],
      },
      refusal: "✖ the forms of CD-27#test-body-logic holds a-let more than once",
    },
    {
      name: "a check address listed twice",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "useless-else",
            clause: "CD-42#useless-else",
          },
          {
            symptom: "work-inside-a-condition",
            name: "useless-else",
            clause: "CD-42#useless-else",
          },
        ],
      },
      refusal:
        "✖ checks holds work-inside-a-condition#useless-else more than once\n✖ the checks of work-inside-a-condition holds CD-42#useless-else more than once",
    },
    {
      name: "one form declared by two checks",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "useless-else",
            forms: ["an-else-after-a-return"],
            fixes: { "an-else-after-a-return": "Drop the else." },
          },
          {
            symptom: "work-inside-a-condition",
            name: "else-after-an-exit",
            forms: ["an-else-after-a-return"],
            fixes: { "an-else-after-a-return": "Return early." },
          },
        ],
      },
      refusal: "✖ the forms of checks holds an-else-after-a-return more than once",
    },
    {
      name: "one fix sentence declared by two checks",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "useless-else",
            forms: ["an-else-after-a-return"],
            fixes: { "an-else-after-a-return": "Drop the else." },
          },
          {
            symptom: "work-inside-a-condition",
            name: "else-after-an-exit",
            forms: ["an-else-after-a-throw"],
            fixes: { "an-else-after-a-throw": "Drop the else." },
          },
        ],
      },
      refusal: "✖ the fixes of checks holds Drop the else. more than once",
    },
    {
      name: "two checks of one symptom on one clause",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "useless-else",
            clause: "CD-42#useless-else",
          },
          {
            symptom: "work-inside-a-condition",
            name: "else-after-an-exit",
            clause: "hone/CD-42#useless-else",
          },
        ],
      },
      refusal: "✖ the checks of work-inside-a-condition holds CD-42#useless-else more than once",
    },
    {
      name: "a symptom naming one case twice in one situation",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          {
            ...SYMPTOM_DOCUMENT,
            mayIndicate: [
              {
                case: "checks-conditions-before-its-work",
                situation: "in a test",
                points: [{ principle: "one-place-decides" }],
              },
              {
                case: "checks-conditions-before-its-work",
                situation: "in a test",
                points: [{ principle: "no-hidden-effects" }],
              },
            ],
          },
        ],
      },
      refusal:
        "✖ the cases of work-inside-a-condition holds checks-conditions-before-its-work: in a test more than once",
    },
    {
      name: "a symptom naming one case twice",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          {
            ...SYMPTOM_DOCUMENT,
            mayIndicate: [
              {
                case: "checks-conditions-before-its-work",
                points: [{ principle: "one-place-decides" }],
              },
              {
                case: "checks-conditions-before-its-work",
                points: [{ principle: "no-hidden-effects" }],
              },
            ],
          },
        ],
      },
      refusal:
        "✖ the cases of work-inside-a-condition holds checks-conditions-before-its-work more than once",
    },
    {
      name: "a rule under a principle the catalogue does not hold",
      document: {
        ...EMPTY_DOCUMENT,
        rules: [
          {
            name: "guard-first",
            title: "Guard first",
            principle: "one-place-decides",
            standing: "accepted",
          },
        ],
      },
      refusal: "✖ rules names one-place-decides, which the catalogue does not hold",
    },
    {
      name: "a case owing a principle the catalogue does not hold",
      document: { ...EMPTY_DOCUMENT, cases: [CASE_DOCUMENT] },
      refusal: "✖ cases names one-place-decides, which the catalogue does not hold",
    },
    {
      name: "a case owing a rule the catalogue does not hold",
      document: {
        ...EMPTY_DOCUMENT,
        principles: PRINCIPLES_DOCUMENT,
        cases: [
          { ...CASE_DOCUMENT, owes: [{ principle: "one-place-decides" }, { rule: "guard-first" }] },
        ],
      },
      refusal: "✖ cases names guard-first, which the catalogue does not hold",
    },
    {
      name: "a case that owes nothing",
      document: { ...EMPTY_DOCUMENT, cases: [{ ...CASE_DOCUMENT, owes: [] }] },
      refusal: "✖ Too small: expected array to have >=1 items\n  → at cases[0].owes",
    },
    {
      name: "a symptom naming a case the catalogue does not hold",
      document: { ...SYMPTOM_HOLDING_DOCUMENT, cases: [] },
      refusal:
        "✖ symptoms names checks-conditions-before-its-work, which the catalogue does not hold",
    },
    {
      name: "a symptom pointing its case at a rule the case does not owe",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          {
            ...SYMPTOM_DOCUMENT,
            mayIndicate: [
              { case: "checks-conditions-before-its-work", points: [{ rule: "guard-first" }] },
            ],
          },
        ],
      },
      refusal:
        "✖ work-inside-a-condition points checks-conditions-before-its-work at guard-first, which checks-conditions-before-its-work does not owe",
    },
    {
      name: "a symptom pointing its case at a principle the catalogue holds and the case does not owe",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          {
            ...SYMPTOM_DOCUMENT,
            mayIndicate: [
              {
                case: "checks-conditions-before-its-work",
                points: [{ principle: "no-hidden-effects" }],
              },
            ],
          },
        ],
      },
      refusal:
        "✖ work-inside-a-condition points checks-conditions-before-its-work at no-hidden-effects, which checks-conditions-before-its-work does not owe",
    },
    {
      name: "a case whose name is cut shorter than its title",
      document: {
        ...EMPTY_DOCUMENT,
        principles: PRINCIPLES_DOCUMENT,
        cases: [{ ...CASE_DOCUMENT, name: "checks-conditions" }],
      },
      refusal:
        "✖ cases names checks-conditions, which its title Checks conditions before its work names checks-conditions-before-its-work",
    },
    {
      name: "a case whose name keeps its title's parenthetical",
      document: {
        ...EMPTY_DOCUMENT,
        principles: PRINCIPLES_DOCUMENT,
        cases: [
          {
            ...CASE_DOCUMENT,
            name: "causes-an-effect-writes-logs",
            title: "Causes an effect (writes, logs)",
          },
        ],
      },
      refusal:
        "✖ cases names causes-an-effect-writes-logs, which its title Causes an effect (writes, logs) names causes-an-effect",
    },
    {
      name: "a symptom with a recipe the catalogue does not hold",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [{ ...SYMPTOM_DOCUMENT, recipes: ["guard-clauses"] }],
      },
      refusal: "✖ symptoms names guard-clauses, which the catalogue does not hold",
    },
    {
      name: "a recipe without the reason it was chosen",
      document: {
        ...EMPTY_DOCUMENT,
        recipes: [
          {
            name: "guard-clauses",
            title: "Guard clauses",
            serves: [{ principle: "no-hidden-effects" }],
            standing: "accepted",
          },
        ],
      },
      refusal: "✖ Invalid input: expected object, received undefined\n  → at recipes[0].reason",
    },
    {
      name: "a recipe reason that does not say whether it is accepted or proposed",
      document: {
        ...EMPTY_DOCUMENT,
        recipes: [
          {
            name: "guard-clauses",
            title: "Guard clauses",
            serves: [{ principle: "no-hidden-effects" }],
            standing: "accepted",
            reason: { text: '"it reads flat"' },
          },
        ],
      },
      refusal:
        '✖ Invalid option: expected one of "accepted"|"proposed"\n  → at recipes[0].reason.standing',
    },
    {
      name: "a recipe serving a rule the catalogue does not hold",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        recipes: [
          {
            name: "guard-clauses",
            title: "Guard clauses",
            serves: [{ rule: "guard-first" }],
            standing: "accepted",
            reason: { text: '"it reads flat"', standing: "accepted" },
          },
        ],
      },
      refusal: "✖ recipes names guard-first, which the catalogue does not hold",
    },
    {
      name: "a recipe with two examples of one name",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        recipes: [
          {
            name: "guard-clauses",
            title: "Guard clauses",
            serves: [{ principle: "one-place-decides" }],
            standing: "accepted",
            reason: { text: '"it reads flat"', standing: "accepted" },
            examples: [
              {
                name: "an-else",
                title: "An else",
                answers: [{ check: "work-inside-a-condition#useless-else", form: "an-else" }],
              },
              {
                name: "an-else",
                title: "An else",
                answers: [{ check: "work-inside-a-condition#useless-else", form: "a-nested-else" }],
              },
            ],
          },
        ],
      },
      refusal: "✖ the examples of guard-clauses holds an-else more than once",
    },
    {
      name: "a recipe example answering something that is not a check address",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        recipes: [
          {
            name: "guard-clauses",
            title: "Guard clauses",
            serves: [{ principle: "one-place-decides" }],
            standing: "accepted",
            reason: { text: '"it reads flat"', standing: "accepted" },
            examples: [
              {
                name: "an-else",
                title: "An else",
                answers: [{ check: "useless-else", form: "an-else" }],
              },
            ],
          },
        ],
      },
      refusal:
        "✖ is not a check address, <symptom>#<check>\n  → at recipes[0].examples[0].answers[0].check",
    },
    {
      name: "a recipe example answering a check the catalogue does not hold",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        recipes: [
          {
            name: "guard-clauses",
            title: "Guard clauses",
            serves: [{ principle: "one-place-decides" }],
            standing: "accepted",
            reason: { text: '"it reads flat"', standing: "accepted" },
            examples: [
              {
                name: "an-else",
                title: "An else",
                answers: [{ check: "work-inside-a-condition#useless-else", form: "an-else" }],
              },
            ],
          },
        ],
      },
      refusal:
        "✖ the example an-else of guard-clauses answers work-inside-a-condition#useless-else, which the catalogue does not hold",
    },
    {
      name: "a recipe example whose recipe serves no rule the form's symptom indicates",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        recipes: [
          {
            name: "guard-clauses",
            title: "Guard clauses",
            serves: [{ principle: "no-hidden-effects" }],
            standing: "accepted",
            reason: { text: '"it reads flat"', standing: "accepted" },
            examples: [
              {
                name: "an-else",
                title: "An else",
                answers: [{ check: "work-inside-a-condition#useless-else", form: "an-else" }],
              },
            ],
          },
        ],
        checks: [{ symptom: "work-inside-a-condition", name: "useless-else" }],
        clauses: [],
      },
      refusal:
        "✖ the example an-else of guard-clauses answers work-inside-a-condition#useless-else, but guard-clauses serves no-hidden-effects, none of which work-inside-a-condition indicates",
    },
    {
      name: "a symptom listing a recipe that serves no rule the symptom indicates",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        recipes: [
          {
            name: "guard-clauses",
            title: "Guard clauses",
            serves: [{ principle: "no-hidden-effects" }],
            standing: "accepted",
            reason: { text: '"it reads flat"', standing: "accepted" },
          },
        ],
        symptoms: [{ ...SYMPTOM_DOCUMENT, recipes: ["guard-clauses"] }],
      },
      refusal:
        "✖ work-inside-a-condition lists the recipe guard-clauses, but guard-clauses serves no-hidden-effects, none of which work-inside-a-condition indicates",
    },
    {
      name: "a recipe serving nothing",
      document: {
        ...EMPTY_DOCUMENT,
        recipes: [
          {
            name: "guard-clauses",
            title: "Guard clauses",
            serves: [],
            standing: "accepted",
            reason: { text: '"it reads flat"', standing: "accepted" },
          },
        ],
      },
      refusal: "✖ Too small: expected array to have >=1 items\n  → at recipes[0].serves",
    },
    {
      name: "a symptom seen by nothing",
      document: { ...SYMPTOM_HOLDING_DOCUMENT, symptoms: [{ ...SYMPTOM_DOCUMENT, seenBy: [] }] },
      refusal: "✖ Too small: expected array to have >=1 items\n  → at symptoms[0].seenBy",
    },
    {
      name: "a symptom seen by something no symptom is seen by",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [{ ...SYMPTOM_DOCUMENT, seenBy: ["eyesight"] }],
      },
      refusal: expect.stringContaining("→ at symptoms[0].seenBy[0]"),
    },
    {
      name: "a correct use by a record kind the catalogue does not hold",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          {
            ...SYMPTOM_DOCUMENT,
            correctUses: [
              { situation: "correct use", kind: "deviation", at: "on the clock adapter" },
            ],
          },
        ],
      },
      refusal: "✖ symptoms names deviation, which the catalogue does not hold",
    },
    {
      name: "a catalogue without debt, which every symptom takes",
      document: {
        ...EMPTY_DOCUMENT,
        recordKinds: [
          {
            name: "authorised-location",
            title: "Authorised location",
            phrase: "an authorised location",
            todaysFormat: "authorised-location",
          },
        ],
      },
      refusal: "✖ recordKinds holds no debt, which every symptom takes",
    },
    {
      name: "a catalogue without an authorised location, which every symptom takes",
      document: {
        ...EMPTY_DOCUMENT,
        recordKinds: [
          { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
        ],
      },
      refusal: "✖ recordKinds holds no authorised-location, which every symptom takes",
    },
    {
      name: "a clause seeing a symptom the catalogue does not hold",
      document: {
        ...EMPTY_DOCUMENT,
        clauses: [
          { clause: "CD-15#loops", sight: { kind: "one-symptom", symptom: "loop-keyword" } },
        ],
      },
      refusal: "✖ clauses names loop-keyword, which the catalogue does not hold",
    },
    {
      name: "a clause demanding a recipe the catalogue does not hold",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        clauses: [
          {
            clause: "CD-9#result-failures",
            sight: {
              kind: "method",
              recipe: "result-union",
              outcomeSeenBy: ["work-inside-a-condition"],
            },
          },
        ],
      },
      refusal: "✖ clauses names result-union, which the catalogue does not hold",
    },
    {
      name: "a clause demanding a method whose outcome no symptom sees",
      document: {
        ...EMPTY_DOCUMENT,
        recipes: [
          {
            name: "result-union",
            title: "Result union",
            serves: [{ principle: "no-hidden-effects" }],
            standing: "accepted",
            reason: { text: '"it makes the output clear"', standing: "accepted" },
          },
        ],
        clauses: [
          {
            clause: "CD-9#result-failures",
            sight: { kind: "method", recipe: "result-union", outcomeSeenBy: [] },
          },
        ],
      },
      refusal:
        "✖ Too small: expected array to have >=1 items\n  → at clauses[0].sight.outcomeSeenBy",
    },
    {
      name: "a check on a symptom the catalogue does not hold",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [{ symptom: "rebinding", name: "useless-else", clause: "CD-42#useless-else" }],
      },
      refusal: "✖ checks names rebinding, which the catalogue does not hold",
    },
    {
      name: "a check on a clause the catalogue does not hold",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [{ symptom: "work-inside-a-condition", name: "loops", clause: "CD-15#loops" }],
      },
      refusal: "✖ checks names CD-15#loops, which the catalogue does not hold",
    },
    {
      name: "a check on a symptom its clause does not see",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          SYMPTOM_DOCUMENT,
          { ...SYMPTOM_DOCUMENT, name: "rebinding", title: "Rebinding" },
        ],
        checks: [{ symptom: "rebinding", name: "useless-else", clause: "CD-42#useless-else" }],
      },
      refusal:
        "✖ checks names rebinding#useless-else on CD-42#useless-else, which does not see rebinding",
    },
    {
      name: "a check on a clause that sees no symptom",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        clauses: [{ clause: "CD-32#pii-redaction", sight: { kind: "outside-the-cases" } }],
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "pii-redaction",
            clause: "CD-32#pii-redaction",
          },
        ],
      },
      refusal:
        "✖ checks names work-inside-a-condition#pii-redaction on CD-32#pii-redaction, which does not see work-inside-a-condition",
    },
    {
      name: "a clause with checks that sees a symptom no check names",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          SYMPTOM_DOCUMENT,
          { ...SYMPTOM_DOCUMENT, name: "rebinding", title: "Rebinding" },
        ],
        clauses: [
          {
            clause: "CD-27#test-body-logic",
            sight: {
              kind: "symptom-by-form",
              forms: [
                { form: "branching-with-if", symptom: "work-inside-a-condition" },
                { form: "a-let", symptom: "rebinding" },
              ],
            },
          },
        ],
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "test-body",
            clause: "CD-27#test-body-logic",
          },
        ],
      },
      refusal: "✖ CD-27#test-body-logic sees rebinding, which no check names",
    },
    {
      name: "an unchecked sighting beside an example answering a check the catalogue does not hold, naming only the sighting",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          SYMPTOM_DOCUMENT,
          { ...SYMPTOM_DOCUMENT, name: "rebinding", title: "Rebinding" },
        ],
        clauses: [
          {
            clause: "CD-27#test-body-logic",
            sight: {
              kind: "symptom-by-form",
              forms: [
                { form: "branching-with-if", symptom: "work-inside-a-condition" },
                { form: "a-let", symptom: "rebinding" },
              ],
            },
          },
        ],
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "test-body",
            clause: "CD-27#test-body-logic",
          },
        ],
        recipes: [
          {
            name: "guard-clauses",
            title: "Guard clauses",
            serves: [{ principle: "one-place-decides" }],
            standing: "accepted",
            reason: { text: '"it reads flat"', standing: "accepted" },
            examples: [
              {
                name: "an-else",
                title: "An else",
                answers: [{ check: "work-inside-a-condition#useless-else", form: "an-else" }],
              },
            ],
          },
        ],
      },
      refusal: "✖ CD-27#test-body-logic sees rebinding, which no check names",
    },
    {
      name: "a correct use that binds a specific but is no authorised location",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          {
            ...SYMPTOM_DOCUMENT,
            correctUses: [{ situation: "correct use", kind: "debt", binds: ["outside-party"] }],
          },
        ],
      },
      refusal: '✖ Unrecognized key: "binds"\n  → at symptoms[0].correctUses[0]',
    },
    {
      name: "two authorised-location correct uses on one symptom that bind differently",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          {
            ...SYMPTOM_DOCUMENT,
            correctUses: [
              { situation: "the adapter", kind: "authorised-location", binds: ["outside-party"] },
              { situation: "a test", kind: "authorised-location" },
            ],
          },
        ],
      },
      refusal:
        "✖ work-inside-a-condition has authorised-location correct uses that bind differently",
    },
    {
      name: "a correct use binding an outside party that no check of its symptom reports",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [
          {
            ...SYMPTOM_DOCUMENT,
            correctUses: [
              { situation: "the adapter", kind: "authorised-location", binds: ["outside-party"] },
            ],
          },
        ],
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "useless-else",
            clause: "CD-42#useless-else",
          },
        ],
      },
      refusal: "✖ work-inside-a-condition binds outside-party, which none of its checks reports",
    },
    {
      name: "a named ban that names nothing",
      document: { ...EMPTY_DOCUMENT, namedBans: [{ outsideDependency: "" }] },
      refusal:
        "✖ Too small: expected string to have >=1 characters\n  → at namedBans[0].outsideDependency",
    },
    {
      name: "a field the catalogue does not define",
      document: { ...EMPTY_DOCUMENT, numbers: [] },
      refusal: '✖ Unrecognized key: "numbers"',
    },
    {
      name: "a version other than 1",
      document: { ...EMPTY_DOCUMENT, version: 2 },
      refusal: "✖ Invalid input: expected 1\n  → at version",
    },
  ])("refuses $name", ({ document, refusal }) => {
    const content = catalogueContentOf({ ruleSet: TOOL_RULE_SET, document });

    expect(content).toEqual({
      outcome: "failed",
      error: refusal,
    });
  });

  it.each([
    {
      name: "a form its check gives no fix, on a check with no clause",
      check: {
        symptom: "work-inside-a-condition",
        name: "test-body",
        forms: ["branching-with-if", "a-ternary"],
        fixes: { "branching-with-if": "Give each outcome its own test." },
      },
      named: /^✖ work-inside-a-condition#test-body .*a-ternary$/,
    },
    {
      name: "a form its check gives no fix, on a check its clause names",
      check: {
        symptom: "work-inside-a-condition",
        name: "useless-else",
        clause: "CD-42#useless-else",
        forms: ["an-else-after-a-return"],
        fixes: {},
      },
      named: /^✖ work-inside-a-condition#useless-else .*an-else-after-a-return$/,
    },
    {
      name: "a fix for a form no piece of its check reports, on a check with no clause",
      check: {
        symptom: "work-inside-a-condition",
        name: "test-body",
        forms: ["branching-with-if"],
        fixes: {
          "branching-with-if": "Give each outcome its own test.",
          "a-switch": "State each case's outcome.",
        },
      },
      named: /^✖ work-inside-a-condition#test-body .*a-switch.*$/,
    },
    {
      name: "a fix for a form no piece of its check reports, on a check its clause names",
      check: {
        symptom: "work-inside-a-condition",
        name: "useless-else",
        clause: "CD-42#useless-else",
        fixes: { "an-else-after-a-return": "Drop the else." },
      },
      named: /^✖ work-inside-a-condition#useless-else .*an-else-after-a-return.*$/,
    },
  ])("refuses $name, naming the check and the form", ({ check, named }) => {
    const document = { ...SYMPTOM_HOLDING_DOCUMENT, checks: [check] };

    const content = catalogueContentOf({ ruleSet: TOOL_RULE_SET, document });

    expect(content).toEqual({ outcome: "failed", error: expect.stringMatching(named) });
  });
});

describe("mapCatalogueFileToContent", () => {
  it("resolves a parsed file to the catalogue the document gives", () => {
    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file: catalogueFileSchema.parse(DOCUMENT),
      inheritedRecordKinds: [],
    });

    expect(content).toEqual(catalogueContentOf({ ruleSet: TOOL_RULE_SET, document: DOCUMENT }));
  });

  it("gives a team's catalogue the record kinds it inherits from Hone's, so it needs none of its own", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");

    const content = mapCatalogueFileToContent({
      ruleSet: { name: acmeRuleSet.value },
      file: catalogueFileSchema.parse({ ...EMPTY_DOCUMENT, recordKinds: [] }),
      inheritedRecordKinds: [AUTHORISED_LOCATION, DEBT],
    });

    expect(content).toEqual({
      outcome: "ok",
      value: EMPTY_CATALOGUE_CONTENT,
    });
  });

  it("refuses a team's catalogue that inherits no debt record kind", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");

    const content = mapCatalogueFileToContent({
      ruleSet: { name: acmeRuleSet.value },
      file: catalogueFileSchema.parse({ ...EMPTY_DOCUMENT, recordKinds: [] }),
      inheritedRecordKinds: [AUTHORISED_LOCATION],
    });

    expect(content).toEqual({
      outcome: "failed",
      error: {
        kind: "unconverted",
        text: "✖ recordKinds holds no debt, which every symptom takes",
      },
    });
  });

  it("refuses a file that holds one name twice", () => {
    const file = catalogueFileSchema.parse({
      ...EMPTY_DOCUMENT,
      principles: [PRINCIPLES_DOCUMENT[0], PRINCIPLES_DOCUMENT[0]],
    });

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
    });

    expect(content).toEqual({
      outcome: "failed",
      error: { kind: "unconverted", text: "✖ principles holds no-hidden-effects more than once" },
    });
  });

  it("refuses a file that names what it does not hold", () => {
    const file = catalogueFileSchema.parse({
      ...EMPTY_DOCUMENT,
      rules: [
        { name: "guard-first", title: "Guard first", principle: "gone", standing: "accepted" },
      ],
    });

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
    });

    expect(content).toEqual({
      outcome: "failed",
      error: { kind: "unconverted", text: expect.stringMatching(/^✖ .*gone/) },
    });
  });
});

describe("recordKindNameSchema", () => {
  it.each(RECORD_KIND_NAMES)("reads the record kind %s", (name) => {
    const parsed = recordKindNameSchema.safeParse(name);

    expect(parsed).toEqual({ success: true, data: name });
  });
});

describe("seenBySchema", () => {
  it.each(SEEN_BY_KINDS)("reads what a symptom is seen by, %s", (seenBy) => {
    const parsed = seenBySchema.safeParse(seenBy);

    expect(parsed).toEqual({ success: true, data: seenBy });
  });
});
