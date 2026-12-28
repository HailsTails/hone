import { describe, expect, it } from "vitest";

import type { FieldRefusal, FieldRefused } from "../../../domain/json-values/field-refused.ts";
import { STANDINGS } from "../../../domain/language-layer/authored-item-types.ts";
import { REVIEW_LENSES } from "../../../domain/language-layer/lensed-item-types.ts";
import { readItemFacts } from "./item-facts.ts";
import type { ItemPlace } from "./item-identity.ts";

const SYMPTOM_FACTS = {
  group: "The outside world reached directly",
  seen: "Any use of Date.",
  mayIndicate: [
    {
      case: "does-one-job",
      quote: "Dating and numbering an order is not the same job as charging it",
      points: [{ rule: "doer-or-orchestrator" }],
    },
  ],
  breachUsuallySits: "in the unit",
  seenBy: ["syntax"],
  reports: "seen",
  recipes: ["result-union"],
  correctUses: [
    { situation: "correct use", kind: "authorised-location", at: "on the clock adapter" },
  ],
};

describe("readItemFacts", () => {
  it.each<{ readonly place: ItemPlace; readonly facts: unknown }>([
    { place: { kind: "principle" }, facts: {} },
    { place: { kind: "rule" }, facts: { principle: "tests-are-ours", standing: "accepted" } },
    {
      place: { kind: "case" },
      facts: {
        standing: "accepted",
        owes: [{ rule: "written-out-answers" }, { principle: "tests-are-ours" }],
      },
    },
    {
      place: { kind: "recipe" },
      facts: {
        serves: [{ rule: "written-out-answers" }],
        standing: "proposed",
        reason: { text: "stub with vi.fn", standing: "accepted" },
      },
    },
    { place: { kind: "record-kind" }, facts: { phrase: "debt" } },
    { place: { kind: "symptom" }, facts: SYMPTOM_FACTS },
    { place: { kind: "check", within: "date-used-directly" }, facts: {} },
    {
      place: { kind: "check", within: "date-used-directly" },
      facts: {
        flagsBeyondTheSymptom: "`as const`.",
        misses: "casts in strings.",
        settingsTracedTo: "none.",
      },
    },
    {
      place: { kind: "symptom" },
      facts: {
        ...SYMPTOM_FACTS,
        howItIsSeen: "types.",
        breachACheckCouldName: "the field.",
        toNameTheBreach: "the declaring type.",
      },
    },
    {
      place: { kind: "rule" },
      facts: {
        principle: "outside-risk-is-carried-on-purpose",
        standing: "accepted",
        namedBans: ["lodash"],
      },
    },
    {
      place: { kind: "rule" },
      facts: {
        principle: "tests-are-ours",
        standing: "accepted",
        lenses: ["ports-handed-in", "test-structure"],
      },
    },
    { place: { kind: "principle" }, facts: { lenses: ["zod-boundary"] } },
  ])("accepts the facts of a $place.kind as they are written", ({ place, facts }) => {
    const itemFacts = readItemFacts({ place, facts });

    expect(itemFacts).toEqual({ outcome: "ok", value: { ...place, facts } });
  });

  it("reads each check an example answers into its symptom and its name", () => {
    const exampleFacts = readItemFacts({
      place: { kind: "example", within: "stub-with-vi-fn" },
      facts: { answers: [{ check: "rebinding#test-body", form: "a-let" }] },
    });

    expect(exampleFacts).toEqual({
      outcome: "ok",
      value: {
        kind: "example",
        within: "stub-with-vi-fn",
        facts: {
          answers: [{ check: { symptom: "rebinding", check: "test-body" }, form: "a-let" }],
        },
      },
    });
  });

  it.each<{
    readonly name: string;
    readonly place: ItemPlace;
    readonly facts: unknown;
    readonly path: FieldRefused["path"];
    readonly refusal: FieldRefusal;
  }>([
    {
      path: ["name"],
      refusal: { kind: "key-not-allowed" },
      name: "a name the file already gives",
      place: { kind: "rule" },
      facts: { name: "x", principle: "tests-are-ours", standing: "accepted" },
    },
    {
      path: ["title"],
      refusal: { kind: "key-not-allowed" },
      name: "a title the heading already gives",
      place: { kind: "principle" },
      facts: { title: "Tests are ours" },
    },
    {
      path: ["symptom"],
      refusal: { kind: "key-not-allowed" },
      name: "a symptom the folder already gives",
      place: { kind: "check", within: "date-used-directly" },
      facts: { symptom: "a" },
    },
    {
      path: ["examples"],
      refusal: { kind: "key-not-allowed" },
      name: "examples, which files of their own give",
      place: { kind: "recipe" },
      facts: {
        serves: [{ rule: "written-out-answers" }],
        standing: "accepted",
        reason: { text: "stub with vi.fn", standing: "accepted" },
        examples: [],
      },
    },
    {
      path: ["answers"],
      refusal: { kind: "list-too-short", minimum: 1 },
      name: "an example that answers no form",
      place: { kind: "example", within: "stub-with-vi-fn" },
      facts: { answers: [] },
    },
    {
      path: ["standing"],
      refusal: { kind: "missing" },
      name: "a missing fact",
      place: { kind: "rule" },
      facts: { principle: "tests-are-ours" },
    },
    {
      path: ["engines"],
      refusal: { kind: "key-not-allowed" },
      name: "engines, which the pieces give",
      place: { kind: "check", within: "date-used-directly" },
      facts: { engines: ["walker"] },
    },
    {
      path: ["todaysFormat"],
      refusal: { kind: "key-not-allowed" },
      name: "a format of today, which the version 1 names give",
      place: { kind: "record-kind" },
      facts: { phrase: "debt", todaysFormat: "file-carve-out" },
    },
    {
      path: ["standing"],
      refusal: { kind: "value-not-allowed", allowed: STANDINGS },
      name: "a standing that is neither accepted nor proposed",
      place: { kind: "rule" },
      facts: { principle: "p", standing: "maybe" },
    },
    {
      path: ["clause"],
      refusal: { kind: "key-not-allowed" },
      name: "a clause, which the version 1 names give",
      place: { kind: "check", within: "date-used-directly" },
      facts: { clause: "CD-17#clock-sources" },
    },
    {
      path: ["forms"],
      refusal: { kind: "key-not-allowed" },
      name: "forms, which the pieces give",
      place: { kind: "check", within: "date-used-directly" },
      facts: { forms: ["a-let"] },
    },
    {
      path: ["namedBans"],
      refusal: { kind: "list-too-short", minimum: 1 },
      name: "a named ban list that is empty",
      place: { kind: "rule" },
      facts: { principle: "p", standing: "accepted", namedBans: [] },
    },
    {
      path: [],
      refusal: { kind: "wrong-type", type: "object" },
      name: "facts that are no object",
      place: { kind: "principle" },
      facts: ["x"],
    },
    {
      path: ["lenses"],
      refusal: { kind: "list-too-short", minimum: 1 },
      name: "a lens list that is empty",
      place: { kind: "rule" },
      facts: { principle: "p", standing: "accepted", lenses: [] },
    },
    {
      path: ["lenses", 0],
      refusal: { kind: "value-not-allowed", allowed: REVIEW_LENSES },
      name: "a lens Hone has no method for",
      place: { kind: "principle" },
      facts: { lenses: ["defended-on-intent"] },
    },
    {
      path: ["lens"],
      refusal: { kind: "key-not-allowed" },
      name: "a lens given alone rather than as a list",
      place: { kind: "rule" },
      facts: { principle: "p", standing: "accepted", lens: "naming" },
    },
  ])("refuses $name", ({ place, facts, path, refusal }) => {
    const itemFacts = readItemFacts({ place, facts });

    expect(itemFacts).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path, refusal }],
    });
  });

  it.each(REVIEW_LENSES)("takes the review lens %s on a rule", (lens) => {
    const facts = { principle: "p", standing: "accepted", lenses: [lens] };

    const itemFacts = readItemFacts({ place: { kind: "rule" }, facts });

    expect(itemFacts).toEqual({ outcome: "ok", value: { kind: "rule", facts } });
  });

  it("refuses an answer that is no check address, and says so", () => {
    const facts = { answers: [{ check: "test-body", form: "a-let" }] };

    const itemFacts = readItemFacts({
      place: { kind: "example", within: "stub-with-vi-fn" },
      facts,
    });

    expect(itemFacts).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["answers", 0, "check"],
          refusal: { kind: "text-misformed", form: "check-address" },
        },
      ],
    });
  });
});
