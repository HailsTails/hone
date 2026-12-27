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
import type { FieldRefusal, FieldRefused } from "../../../domain/report/field-refused.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { readDocumentFields } from "../document-fields.ts";
import {
  recordKindNameSchema,
  seenBySchema,
  catalogueFileSchema,
  mapCatalogueFileToContent,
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

describe("mapCatalogueFileToContent", () => {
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

    const file = catalogueFileSchema.parse({ ...DOCUMENT, clauses: [], checks: [] });

    const content = mapCatalogueFileToContent({ ruleSet: acme, file, inheritedRecordKinds: [] });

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
    const guardClauses = {
      name: "guard-clauses",
      title: "Guard clauses",
      standing: "accepted",
      reason,
    };
    const file = catalogueFileSchema.parse({
      ...SYMPTOM_HOLDING_DOCUMENT,
      clauses: [],
      recipes: [
        {
          ...guardClauses,
          serves: [{ principle: "no-hidden-effects" }, { principle: "one-place-decides" }],
          examples: [{ name: "an-else", title: "An else", answers: written }],
        },
      ],
      checks: [{ symptom: "work-inside-a-condition", name: "useless-else" }],
    });
    const checksConditions: Case = {
      ...CHECKS_CONDITIONS_BEFORE_ITS_WORK,
      ruleSet,
      owes: [{ kind: "principle", principle }],
    };
    const mayIndicate = [{ case: checksConditions, points: [{ kind: "principle", principle }] }];

    const content = mapCatalogueFileToContent({ ruleSet, file, inheritedRecordKinds: [] });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        ...EMPTY_CATALOGUE_CONTENT,
        principles: [{ ...NO_HIDDEN_EFFECTS, ruleSet }, principle],
        cases: [checksConditions],
        symptoms: [{ ...WORK_INSIDE_A_CONDITION, ruleSet, mayIndicate }],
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
            ruleSet,
            examples: [{ name: "an-else", page: "guard-clauses/an-else.md", answers }],
          },
        ],
      },
    });
  });

  it("holds a team check's form that has no fix sentence as missing its fix", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const ruleSet = { name: acme.value };
    const file = catalogueFileSchema.parse({
      ...SYMPTOM_HOLDING_DOCUMENT,
      clauses: [],
      checks: [
        {
          symptom: "work-inside-a-condition",
          name: "passed-on",
          forms: ["a-let-passed-on", "a-ternary"],
          fixes: { "a-let-passed-on": "Give the double a fixed answer." },
        },
      ],
    });
    const principle = { ...ONE_PLACE_DECIDES, ruleSet };
    const checksConditions: Case = {
      ...CHECKS_CONDITIONS_BEFORE_ITS_WORK,
      ruleSet,
      owes: [{ kind: "principle", principle }],
    };
    const mayIndicate = [{ case: checksConditions, points: [{ kind: "principle", principle }] }];

    const content = mapCatalogueFileToContent({ ruleSet, file, inheritedRecordKinds: [] });

    expect(content).toEqual({
      outcome: "ok",
      value: {
        ...EMPTY_CATALOGUE_CONTENT,
        principles: [{ ...NO_HIDDEN_EFFECTS, ruleSet }, principle],
        cases: [checksConditions],
        symptoms: [{ ...WORK_INSIDE_A_CONDITION, ruleSet, mayIndicate }],
        checks: [
          {
            name: "passed-on",
            symptom: { ruleSet, name: "work-inside-a-condition" },
            page: "work-inside-a-condition/passed-on.md",
            forms: [
              { name: "a-let-passed-on", fix: "Give the double a fixed answer." },
              { name: "a-ternary", missing: "fix" },
            ],
            findingSpecifics: [],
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

    const file = catalogueFileSchema.parse(document);

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
    });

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

    const file = catalogueFileSchema.parse(document);

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
    });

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

    const file = catalogueFileSchema.parse(document);

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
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
        reviewOnlyChecks: [],
        checks: [],
        namedBans: [],
      },
    });
  });

  it("lists each symptom a clause no check names sees as a review-only check, by the clause's sight", () => {
    const document = { ...DOCUMENT, checks: [], namedBans: [] };

    const file = catalogueFileSchema.parse(document);

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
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

    const file = catalogueFileSchema.parse(document);

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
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
        reviewOnlyChecks: [],
        checks: [LOOPS_CHECK, LOOP_TEST_BODY_CHECK],
        namedBans: [],
      },
    });
  });

  it("reads each named ban as the outside dependency it bans", () => {
    const document = { ...EMPTY_DOCUMENT, namedBans: [{ outsideDependency: "lodash" }] };

    const file = catalogueFileSchema.parse(document);

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
    });

    expect(content).toEqual({
      outcome: "ok",
      value: { ...EMPTY_CATALOGUE_CONTENT, namedBans: [{ outsideDependency: "lodash" }] },
    });
  });

  it("reads a symptom's breach facts and a check's margin facts as page facts, keeping them off the catalogue", () => {
    const [symptom] = DOCUMENT.symptoms;

    const file = catalogueFileSchema.parse({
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
    });

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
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

    const file = catalogueFileSchema.parse({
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
    });

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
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
    const file = catalogueFileSchema.parse({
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
    });

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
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
    const file = catalogueFileSchema.parse({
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
    });

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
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
    const file = catalogueFileSchema.parse(EMPTY_DOCUMENT);

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
    });

    expect(content).toEqual({
      outcome: "ok",
      value: EMPTY_CATALOGUE_CONTENT,
    });
  });

  it("refuses each name a listing holds twice, listing by listing", () => {
    const rule = {
      name: "guard-first",
      title: "Guard first",
      principle: "one-place-decides",
      standing: "accepted",
    };
    const recipe = {
      name: "guard-clauses",
      title: "Guard clauses",
      serves: [{ principle: "one-place-decides" }],
      standing: "accepted",
      reason: { text: "it reads flat", standing: "accepted" },
    };
    const debt = { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" };
    const file = catalogueFileSchema.parse({
      ...SYMPTOM_HOLDING_DOCUMENT,
      rules: [rule, rule],
      recipes: [recipe, recipe],
      recordKinds: [debt, debt],
      symptoms: [SYMPTOM_DOCUMENT, SYMPTOM_DOCUMENT],
    });

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
    });

    expect(content).toEqual({
      outcome: "failed",
      error: [
        { kind: "name-listed-twice", listing: "rules", name: "guard-first" },
        { kind: "name-listed-twice", listing: "recipes", name: "guard-clauses" },
        { kind: "name-listed-twice", listing: "recordKinds", name: "debt" },
        { kind: "name-listed-twice", listing: "symptoms", name: "work-inside-a-condition" },
      ],
    });
  });

  it.each<{
    readonly name: string;
    readonly document: ReadonlyJsonValue;
    readonly faults: readonly ReadonlyJsonValue[];
  }>([
    {
      name: "a principle listed twice",
      document: {
        ...EMPTY_DOCUMENT,
        principles: [
          { name: "no-hidden-effects", title: "No hidden effects" },
          { name: "no-hidden-effects", title: "No hidden effects" },
        ],
      },
      faults: [{ kind: "name-listed-twice", listing: "principles", name: "no-hidden-effects" }],
    },
    {
      name: "a case listed twice",
      document: { ...SYMPTOM_HOLDING_DOCUMENT, cases: [CASE_DOCUMENT, CASE_DOCUMENT] },
      faults: [
        { kind: "name-listed-twice", listing: "cases", name: "checks-conditions-before-its-work" },
      ],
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
      faults: [
        {
          kind: "clause-listed-twice",
          clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-32", clause: "pii-redaction" },
        },
      ],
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
      faults: [
        {
          kind: "form-listed-twice",
          clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-27", clause: "test-body-logic" },
          form: "a-let",
        },
      ],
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
      faults: [
        {
          kind: "name-listed-twice",
          listing: "checks",
          name: "work-inside-a-condition#useless-else",
        },
        {
          kind: "clause-checked-twice",
          symptom: "work-inside-a-condition",
          clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-42", clause: "useless-else" },
        },
      ],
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
      faults: [{ kind: "form-declared-twice", form: "an-else-after-a-return" }],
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
      faults: [{ kind: "fix-declared-twice", fix: "Drop the else." }],
    },
    {
      name: "a form its check gives no fix, on a check with no clause",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "test-body",
            forms: ["branching-with-if", "a-ternary"],
            fixes: { "branching-with-if": "Give each outcome its own test." },
          },
        ],
      },
      faults: [
        {
          kind: "form-without-a-fix",
          check: "work-inside-a-condition#test-body",
          form: "a-ternary",
        },
      ],
    },
    {
      name: "a form its check gives no fix, on a check its clause names",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "useless-else",
            clause: "CD-42#useless-else",
            forms: ["an-else-after-a-return"],
            fixes: {},
          },
        ],
      },
      faults: [
        {
          kind: "form-without-a-fix",
          check: "work-inside-a-condition#useless-else",
          form: "an-else-after-a-return",
        },
      ],
    },
    {
      name: "a fix for a form no piece of its check reports, on a check with no clause",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "test-body",
            forms: ["branching-with-if"],
            fixes: {
              "branching-with-if": "Give each outcome its own test.",
              "a-switch": "State each case's outcome.",
            },
          },
        ],
      },
      faults: [
        {
          kind: "fix-for-an-undeclared-form",
          check: "work-inside-a-condition#test-body",
          form: "a-switch",
        },
      ],
    },
    {
      name: "a fix for a form no piece of its check reports, on a check its clause names",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [
          {
            symptom: "work-inside-a-condition",
            name: "useless-else",
            clause: "CD-42#useless-else",
            fixes: { "an-else-after-a-return": "Drop the else." },
          },
        ],
      },
      faults: [
        {
          kind: "fix-for-an-undeclared-form",
          check: "work-inside-a-condition#useless-else",
          form: "an-else-after-a-return",
        },
      ],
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
      faults: [
        {
          kind: "clause-checked-twice",
          symptom: "work-inside-a-condition",
          clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-42", clause: "useless-else" },
        },
      ],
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
      faults: [
        {
          kind: "situation-indicated-twice",
          symptom: "work-inside-a-condition",
          case: "checks-conditions-before-its-work",
          situation: "in a test",
        },
      ],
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
      faults: [
        {
          kind: "case-indicated-twice",
          symptom: "work-inside-a-condition",
          case: "checks-conditions-before-its-work",
        },
      ],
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
      faults: [{ kind: "name-unheld", listing: "rules", name: "one-place-decides" }],
    },
    {
      name: "a case owing a principle the catalogue does not hold",
      document: { ...EMPTY_DOCUMENT, cases: [CASE_DOCUMENT] },
      faults: [{ kind: "name-unheld", listing: "cases", name: "one-place-decides" }],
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
      faults: [{ kind: "name-unheld", listing: "cases", name: "guard-first" }],
    },
    {
      name: "a symptom naming a case the catalogue does not hold",
      document: { ...SYMPTOM_HOLDING_DOCUMENT, cases: [] },
      faults: [
        { kind: "name-unheld", listing: "symptoms", name: "checks-conditions-before-its-work" },
      ],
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
      faults: [
        {
          kind: "point-unowed",
          symptom: "work-inside-a-condition",
          case: "checks-conditions-before-its-work",
          point: "guard-first",
        },
      ],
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
      faults: [
        {
          kind: "point-unowed",
          symptom: "work-inside-a-condition",
          case: "checks-conditions-before-its-work",
          point: "no-hidden-effects",
        },
      ],
    },
    {
      name: "a case whose name is cut shorter than its title",
      document: {
        ...EMPTY_DOCUMENT,
        principles: PRINCIPLES_DOCUMENT,
        cases: [{ ...CASE_DOCUMENT, name: "checks-conditions" }],
      },
      faults: [
        {
          kind: "case-misnamed",
          name: "checks-conditions",
          title: "Checks conditions before its work",
          titled: "checks-conditions-before-its-work",
        },
      ],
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
      faults: [
        {
          kind: "case-misnamed",
          name: "causes-an-effect-writes-logs",
          title: "Causes an effect (writes, logs)",
          titled: "causes-an-effect",
        },
      ],
    },
    {
      name: "a symptom with a recipe the catalogue does not hold",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [{ ...SYMPTOM_DOCUMENT, recipes: ["guard-clauses"] }],
      },
      faults: [{ kind: "name-unheld", listing: "symptoms", name: "guard-clauses" }],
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
      faults: [{ kind: "name-unheld", listing: "recipes", name: "guard-first" }],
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
      faults: [{ kind: "example-listed-twice", recipe: "guard-clauses", example: "an-else" }],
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
      faults: [
        {
          kind: "check-unheld",
          recipe: "guard-clauses",
          example: "an-else",
          check: "work-inside-a-condition#useless-else",
        },
      ],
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
      faults: [
        {
          kind: "example-not-indicated",
          recipe: "guard-clauses",
          example: "an-else",
          check: "work-inside-a-condition#useless-else",
          symptom: "work-inside-a-condition",
          serves: ["no-hidden-effects"],
        },
      ],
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
      faults: [
        {
          kind: "recipe-not-indicated",
          symptom: "work-inside-a-condition",
          recipe: "guard-clauses",
          serves: ["no-hidden-effects"],
        },
      ],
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
      faults: [{ kind: "name-unheld", listing: "symptoms", name: "deviation" }],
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
      faults: [{ kind: "record-kind-missing", recordKind: "debt" }],
    },
    {
      name: "a catalogue without an authorised location, which every symptom takes",
      document: {
        ...EMPTY_DOCUMENT,
        recordKinds: [
          { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
        ],
      },
      faults: [{ kind: "record-kind-missing", recordKind: "authorised-location" }],
    },
    {
      name: "a clause seeing a symptom the catalogue does not hold",
      document: {
        ...EMPTY_DOCUMENT,
        clauses: [
          { clause: "CD-15#loops", sight: { kind: "one-symptom", symptom: "loop-keyword" } },
        ],
      },
      faults: [{ kind: "name-unheld", listing: "clauses", name: "loop-keyword" }],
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
      faults: [{ kind: "name-unheld", listing: "clauses", name: "result-union" }],
    },
    {
      name: "a check on a symptom the catalogue does not hold",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [{ symptom: "rebinding", name: "useless-else", clause: "CD-42#useless-else" }],
      },
      faults: [{ kind: "name-unheld", listing: "checks", name: "rebinding" }],
    },
    {
      name: "a check on a clause the catalogue does not hold",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        checks: [{ symptom: "work-inside-a-condition", name: "loops", clause: "CD-15#loops" }],
      },
      faults: [
        {
          kind: "clause-unheld",
          clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-15", clause: "loops" },
        },
      ],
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
      faults: [
        {
          kind: "check-out-of-sight",
          check: "rebinding#useless-else",
          clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-42", clause: "useless-else" },
          symptom: "rebinding",
        },
      ],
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
      faults: [
        {
          kind: "check-out-of-sight",
          check: "work-inside-a-condition#pii-redaction",
          clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-32", clause: "pii-redaction" },
          symptom: "work-inside-a-condition",
        },
      ],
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
      faults: [
        {
          kind: "sighting-unchecked",
          clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-27", clause: "test-body-logic" },
          symptom: "rebinding",
        },
      ],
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
      faults: [
        {
          kind: "sighting-unchecked",
          clause: { ruleSet: TOOL_RULE_SET, discipline: "CD-27", clause: "test-body-logic" },
          symptom: "rebinding",
        },
      ],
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
      faults: [{ kind: "divergent-bindings", symptom: "work-inside-a-condition" }],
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
      faults: [
        {
          kind: "binding-not-reported",
          symptom: "work-inside-a-condition",
          specific: "outside-party",
        },
      ],
    },
  ])("refuses $name", ({ document, faults }) => {
    const file = catalogueFileSchema.parse(document);

    const content = mapCatalogueFileToContent({
      ruleSet: TOOL_RULE_SET,
      file,
      inheritedRecordKinds: [],
    });

    expect(content).toEqual({ outcome: "failed", error: faults });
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
      error: [{ kind: "record-kind-missing", recordKind: "debt" }],
    });
  });
});

describe("catalogueFileSchema", () => {
  it.each<{
    readonly name: string;
    readonly document: ReadonlyJsonValue;
    readonly path: FieldRefused["path"];
    readonly refusal: FieldRefusal;
  }>([
    {
      name: "a name that is not lower-case and hyphenated",
      document: {
        ...EMPTY_DOCUMENT,
        principles: [{ name: "No hidden effects", title: "No hidden effects" }],
      },
      path: ["principles", 0, "name"],
      refusal: { kind: "text-misformed", form: "catalogue-name" },
    },
    {
      name: "an engine list on the catalogue",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        engines: [{ name: "eslint" }, { name: "eslint" }],
      },
      path: ["engines"],
      refusal: { kind: "key-not-allowed" },
    },
    {
      name: "a case that owes nothing",
      document: { ...EMPTY_DOCUMENT, cases: [{ ...CASE_DOCUMENT, owes: [] }] },
      path: ["cases", 0, "owes"],
      refusal: { kind: "list-too-short", minimum: 1 },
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
      path: ["recipes", 0, "reason"],
      refusal: { kind: "missing" },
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
      path: ["recipes", 0, "reason", "standing"],
      refusal: { kind: "missing" },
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
      path: ["recipes", 0, "examples", 0, "answers", 0, "check"],
      refusal: { kind: "text-misformed", form: "check-address" },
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
      path: ["recipes", 0, "serves"],
      refusal: { kind: "list-too-short", minimum: 1 },
    },
    {
      name: "a symptom seen by nothing",
      document: { ...SYMPTOM_HOLDING_DOCUMENT, symptoms: [{ ...SYMPTOM_DOCUMENT, seenBy: [] }] },
      path: ["symptoms", 0, "seenBy"],
      refusal: { kind: "list-too-short", minimum: 1 },
    },
    {
      name: "a symptom seen by something no symptom is seen by",
      document: {
        ...SYMPTOM_HOLDING_DOCUMENT,
        symptoms: [{ ...SYMPTOM_DOCUMENT, seenBy: ["eyesight"] }],
      },
      path: ["symptoms", 0, "seenBy", 0],
      refusal: { kind: "value-not-allowed", allowed: SEEN_BY_KINDS },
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
      path: ["clauses", 0, "sight", "outcomeSeenBy"],
      refusal: { kind: "list-too-short", minimum: 1 },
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
      path: ["symptoms", 0, "correctUses", 0, "binds"],
      refusal: { kind: "key-not-allowed" },
    },
    {
      name: "a named ban that names nothing",
      document: { ...EMPTY_DOCUMENT, namedBans: [{ outsideDependency: "" }] },
      path: ["namedBans", 0, "outsideDependency"],
      refusal: { kind: "text-too-short", minimum: 1 },
    },
    {
      name: "a field the catalogue does not define",
      document: { ...EMPTY_DOCUMENT, numbers: [] },
      path: ["numbers"],
      refusal: { kind: "key-not-allowed" },
    },
    {
      name: "a version other than 1",
      document: { ...EMPTY_DOCUMENT, version: 2 },
      path: ["version"],
      refusal: { kind: "value-not-allowed", allowed: [1] },
    },
  ])("refuses $name", ({ document, path, refusal }) => {
    const fields = readDocumentFields({ schema: catalogueFileSchema, document });

    expect(fields).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path, refusal }],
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
