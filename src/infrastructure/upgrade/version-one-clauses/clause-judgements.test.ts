import { describe, expect, it } from "vitest";

import type { HeldNames } from "../../../application/ports/catalogue-additions.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { clauseAddressSchema } from "../discipline-exceptions-folder/clause-address.ts";
import type { SightedClause } from "../version-one-names/clause-sight-wire.ts";
import { findClauseFaults, listReviewOnlyChecks } from "./clause-judgements.ts";

const USELESS_ELSE: ClauseAddress = clauseAddressSchema.parse("CD-42#useless-else");

const TEST_BODY_LOGIC: ClauseAddress = clauseAddressSchema.parse("CD-27#test-body-logic");

const RESULT_FAILURES: ClauseAddress = clauseAddressSchema.parse("CD-9#result-failures");

const USELESS_ELSE_SEEN: SightedClause = {
  clause: USELESS_ELSE,
  sight: { kind: "one-symptom", symptom: "work-inside-a-condition" },
};

const TEST_BODY_SEEN: SightedClause = {
  clause: TEST_BODY_LOGIC,
  sight: {
    kind: "symptom-by-form",
    forms: [
      { form: "branching-with-if", symptom: "work-inside-a-condition" },
      { form: "a-ternary", symptom: "work-inside-a-condition" },
      { form: "a-let", symptom: "rebinding" },
    ],
  },
};

describe("findClauseFaults", () => {
  it.each([
    {
      name: "nothing in clauses whose symptoms and recipes are held and whose checks name every symptom they see",
      clauses: [
        USELESS_ELSE_SEEN,
        TEST_BODY_SEEN,
        {
          clause: RESULT_FAILURES,
          sight: { kind: "method", recipe: "result-union", outcomeSeenBy: ["rebinding"] },
        },
      ],
      checks: [
        ["work-inside-a-condition#useless-else", USELESS_ELSE],
        ["work-inside-a-condition#test-body", TEST_BODY_LOGIC],
        ["rebinding#test-body", TEST_BODY_LOGIC],
      ],
      faults: [],
    },
    {
      name: "nothing in clauses no check names, each seeing a symptom",
      clauses: [USELESS_ELSE_SEEN, TEST_BODY_SEEN],
      checks: [],
      faults: [],
    },
    {
      name: "each clause listed twice",
      clauses: [USELESS_ELSE_SEEN, USELESS_ELSE_SEEN, TEST_BODY_SEEN, TEST_BODY_SEEN],
      checks: [],
      faults: [
        { kind: "clause-listed-twice", clause: USELESS_ELSE },
        { kind: "clause-listed-twice", clause: TEST_BODY_LOGIC },
      ],
    },
    {
      name: "a form listed twice for a clause after another",
      clauses: [
        USELESS_ELSE_SEEN,
        {
          clause: TEST_BODY_LOGIC,
          sight: {
            kind: "symptom-by-form",
            forms: [
              { form: "a-let", symptom: "rebinding" },
              { form: "a-let", symptom: "rebinding" },
            ],
          },
        },
      ],
      checks: [],
      faults: [{ kind: "form-listed-twice", clause: TEST_BODY_LOGIC, form: "a-let" }],
    },
    {
      name: "two checks of one symptom on one clause",
      clauses: [USELESS_ELSE_SEEN],
      checks: [
        ["work-inside-a-condition#useless-else", USELESS_ELSE],
        ["work-inside-a-condition#else-after-an-exit", USELESS_ELSE],
      ],
      faults: [
        { kind: "clause-checked-twice", symptom: "work-inside-a-condition", clause: USELESS_ELSE },
      ],
    },
    {
      name: "each clause seeing a symptom the catalogue does not hold",
      clauses: [
        { clause: USELESS_ELSE, sight: { kind: "one-symptom", symptom: "loop-keyword" } },
        { clause: RESULT_FAILURES, sight: { kind: "one-symptom", symptom: "dead-code" } },
      ],
      checks: [],
      faults: [
        { kind: "name-unheld", listing: "clauses", name: "loop-keyword" },
        { kind: "name-unheld", listing: "clauses", name: "dead-code" },
      ],
    },
    {
      name: "a clause demanding a recipe and an outcome the catalogue does not hold, the recipe first",
      clauses: [
        {
          clause: RESULT_FAILURES,
          sight: { kind: "method", recipe: "guard-clauses", outcomeSeenBy: ["loop-keyword"] },
        },
      ],
      checks: [],
      faults: [
        { kind: "name-unheld", listing: "clauses", name: "guard-clauses" },
        { kind: "name-unheld", listing: "clauses", name: "loop-keyword" },
      ],
    },
    {
      name: "each check on a clause no clause lists",
      clauses: [],
      checks: [
        ["work-inside-a-condition#useless-else", USELESS_ELSE],
        ["rebinding#test-body", TEST_BODY_LOGIC],
      ],
      faults: [
        { kind: "clause-unheld", clause: USELESS_ELSE },
        { kind: "clause-unheld", clause: TEST_BODY_LOGIC },
      ],
    },
    {
      name: "a check on a symptom its clause does not see, leaving the symptom no check names for later",
      clauses: [USELESS_ELSE_SEEN],
      checks: [["rebinding#useless-else", USELESS_ELSE]],
      faults: [
        {
          kind: "check-out-of-sight",
          check: "rebinding#useless-else",
          clause: USELESS_ELSE,
          symptom: "rebinding",
        },
      ],
    },
    {
      name: "a check on a clause that sees no symptom, after a check in sight",
      clauses: [TEST_BODY_SEEN, { clause: USELESS_ELSE, sight: { kind: "outside-the-cases" } }],
      checks: [
        ["rebinding#test-body", TEST_BODY_LOGIC],
        ["rebinding#useless-else", USELESS_ELSE],
      ],
      faults: [
        {
          kind: "check-out-of-sight",
          check: "rebinding#useless-else",
          clause: USELESS_ELSE,
          symptom: "rebinding",
        },
      ],
    },
    {
      name: "a check on a method's outcome",
      clauses: [
        {
          clause: RESULT_FAILURES,
          sight: { kind: "method", recipe: "result-union", outcomeSeenBy: ["rebinding"] },
        },
      ],
      checks: [["rebinding#result-failures", RESULT_FAILURES]],
      faults: [
        {
          kind: "check-out-of-sight",
          check: "rebinding#result-failures",
          clause: RESULT_FAILURES,
          symptom: "rebinding",
        },
      ],
    },
    {
      name: "each clause with checks that sees a symptom no check names",
      clauses: [
        TEST_BODY_SEEN,
        {
          clause: RESULT_FAILURES,
          sight: {
            kind: "symptom-by-form",
            forms: [
              { form: "a-throw", symptom: "work-inside-a-condition" },
              { form: "a-let", symptom: "rebinding" },
            ],
          },
        },
      ],
      checks: [
        ["work-inside-a-condition#test-body", TEST_BODY_LOGIC],
        ["rebinding#result-failures", RESULT_FAILURES],
      ],
      faults: [
        { kind: "sighting-unchecked", clause: TEST_BODY_LOGIC, symptom: "rebinding" },
        {
          kind: "sighting-unchecked",
          clause: RESULT_FAILURES,
          symptom: "work-inside-a-condition",
        },
      ],
    },
  ] as const)("finds $name", ({ clauses, checks, faults }) => {
    const held: HeldNames = {
      symptoms: [{ name: "work-inside-a-condition" }, { name: "rebinding" }],
      recipes: [{ name: "result-union" }],
    };

    const found = findClauseFaults({
      clauses,
      names: { clauseOfCheck: new Map(checks) },
      ...held,
    });

    expect(found).toEqual(faults);
  });
});

describe("listReviewOnlyChecks", () => {
  it("lists each symptom a clause no check names sees, by the clause's sight, and none for a clause a check names", () => {
    const reviewOnly = listReviewOnlyChecks({
      clauses: [
        USELESS_ELSE_SEEN,
        TEST_BODY_SEEN,
        {
          clause: RESULT_FAILURES,
          sight: {
            kind: "method",
            recipe: "result-union",
            outcomeSeenBy: ["loop-keyword", "rebinding"],
          },
        },
        {
          clause: clauseAddressSchema.parse("CD-9#throws"),
          sight: { kind: "outside-the-cases" },
        },
      ],
      names: { clauseOfCheck: new Map([["work-inside-a-condition#test-body", TEST_BODY_LOGIC]]) },
    });

    expect(reviewOnly).toEqual([
      "work-inside-a-condition#useless-else",
      "loop-keyword#result-failures",
      "rebinding#result-failures",
    ]);
  });
});
