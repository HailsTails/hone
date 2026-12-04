import { describe, expect, it } from "vitest";

import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { clauseIdOf } from "../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../rule-set/rule-set-name-of.ts";
import { checkAddressOf, qualifiedCheckAddressOf } from "./check-address.ts";
import type {
  Check,
  Engine,
  Principle,
  Recipe,
  RecordKind,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "./symptom-catalogue.ts";

const NO_HIDDEN_EFFECTS: Principle = { name: "no-hidden-effects", title: "No hidden effects" };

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

const WALKER: Engine = { name: "walker" };

const LOOP_KEYWORD: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [
    {
      case: {
        name: "makes-a-new-value-from-what-it-has",
        title: "Makes a new value from what it has",
        standing: "accepted",
        owes: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
      },
      points: [{ kind: "principle", principle: NO_HIDDEN_EFFECTS }],
    },
  ],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const REBINDING: Symptom = { ...LOOP_KEYWORD, name: "rebinding", title: "Rebinding" };

const LOOPS_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const TEST_BODY_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-27"),
  clause: clauseIdOf("test-body-logic"),
};

const LAYERING_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-13"),
  clause: clauseIdOf("layer-boundaries"),
};

const RESULT_FAILURES_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-9"),
  clause: clauseIdOf("result-failures"),
};

const FAILURES_AS_VALUES: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "failures-as-values",
  title: "Failures as values",
  standing: "accepted",
  reason: { text: "A caller handles each named failure.", standing: "accepted" },
};

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  clause: LOOPS_CLAUSE,
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
};

const LOOP_KEYWORD_TEST_BODY: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
};

const REBINDING_TEST_BODY: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  page: "rebinding/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
};

const CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [],
  recipes: [FAILURES_AS_VALUES],
  recordKinds: [AUTHORISED_LOCATION, DEBT],
  symptoms: [LOOP_KEYWORD, REBINDING],
  clauses: [
    {
      clause: LOOPS_CLAUSE,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
    },
    {
      clause: TEST_BODY_CLAUSE,
      sight: {
        kind: "symptom-by-form",
        forms: [
          { form: "a-for-loop", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
          { form: "a-let", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
        ],
      },
    },
    {
      clause: LAYERING_CLAUSE,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
    {
      clause: RESULT_FAILURES_CLAUSE,
      sight: {
        kind: "method",
        recipe: FAILURES_AS_VALUES,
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
  checks: [LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
  namedBans: [],
};

type AddressRow = { readonly name: string; readonly check: Check; readonly address: string };

describe("checkAddressOf", () => {
  it.each<AddressRow>([
    {
      name: "a check that is its clause's only check",
      check: LOOP_KEYWORD_LOOPS,
      address: "loop-keyword#loops",
    },
    {
      name: "one symptom's check on a clause that sees several",
      check: REBINDING_TEST_BODY,
      address: "rebinding#test-body",
    },
  ])("addresses $name by its symptom and its name", ({ check, address }) => {
    expect(checkAddressOf({ check })).toBe(address);
  });
});

describe("qualifiedCheckAddressOf", () => {
  it("gives a check of Hone's own rule set by its symptom and name alone", () => {
    expect(qualifiedCheckAddressOf({ check: LOOP_KEYWORD_LOOPS })).toBe("loop-keyword#loops");
  });

  it("puts the team's rule set before a check of a team's symptom", () => {
    expect(
      qualifiedCheckAddressOf({
        check: {
          ...LOOP_KEYWORD_LOOPS,
          symptom: { ...LOOP_KEYWORD, ruleSet: { name: ruleSetNameOf("acme") } },
        },
      }),
    ).toBe("acme/loop-keyword#loops");
  });
});
