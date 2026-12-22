import { describe, expect, it } from "vitest";

import { REVIEW_LENSES } from "../../../domain/language-layer/lensed-item-types.ts";
import { createItemFacts } from "./item-facts.ts";
import type { ItemKind } from "./item-identity.ts";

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

describe("createItemFacts", () => {
  it.each<{ readonly kind: ItemKind; readonly facts: unknown }>([
    { kind: "principle", facts: {} },
    { kind: "rule", facts: { principle: "tests-are-ours", standing: "accepted" } },
    {
      kind: "case",
      facts: {
        standing: "accepted",
        owes: [{ rule: "written-out-answers" }, { principle: "tests-are-ours" }],
      },
    },
    {
      kind: "recipe",
      facts: {
        serves: [{ rule: "written-out-answers" }],
        standing: "proposed",
        reason: { text: "stub with vi.fn", standing: "accepted" },
      },
    },
    { kind: "record-kind", facts: { phrase: "debt" } },
    { kind: "symptom", facts: SYMPTOM_FACTS },
    { kind: "check", facts: {} },
    {
      kind: "check",
      facts: {
        flagsBeyondTheSymptom: "`as const`.",
        misses: "casts in strings.",
        settingsTracedTo: "none.",
      },
    },
    {
      kind: "symptom",
      facts: {
        ...SYMPTOM_FACTS,
        howItIsSeen: "types.",
        breachACheckCouldName: "the field.",
        toNameTheBreach: "the declaring type.",
      },
    },
    {
      kind: "rule",
      facts: {
        principle: "outside-risk-is-carried-on-purpose",
        standing: "accepted",
        namedBans: ["lodash"],
      },
    },
    {
      kind: "rule",
      facts: {
        principle: "tests-are-ours",
        standing: "accepted",
        lenses: ["ports-handed-in", "test-structure"],
      },
    },
    { kind: "principle", facts: { lenses: ["zod-boundary"] } },
    { kind: "term", facts: { kind: "name-ending", word: "Of" } },
    { kind: "term", facts: { kind: "name-ending", word: "Over", notEndingIn: ["CarriedOver"] } },
    { kind: "term", facts: { kind: "plain-word", word: "Over" } },
  ])("accepts the facts of a $kind as they are written", ({ kind, facts }) => {
    const itemFacts = createItemFacts({ kind, facts });

    expect(itemFacts).toEqual({ outcome: "ok", value: { kind, facts } });
  });

  it("reads each check an example answers into its symptom and its name", () => {
    const exampleFacts = createItemFacts({
      kind: "example",
      facts: { answers: [{ check: "rebinding#test-body", form: "a-let" }] },
    });

    expect(exampleFacts).toEqual({
      outcome: "ok",
      value: {
        kind: "example",
        facts: {
          answers: [{ check: { symptom: "rebinding", check: "test-body" }, form: "a-let" }],
        },
      },
    });
  });

  it.each<{ readonly name: string; readonly kind: ItemKind; readonly facts: unknown }>([
    {
      name: "a name the file already gives",
      kind: "rule",
      facts: { name: "x", principle: "tests-are-ours", standing: "accepted" },
    },
    {
      name: "a title the heading already gives",
      kind: "principle",
      facts: { title: "Tests are ours" },
    },
    { name: "a symptom the folder already gives", kind: "check", facts: { symptom: "a" } },
    {
      name: "examples, which files of their own give",
      kind: "recipe",
      facts: {
        serves: [{ rule: "written-out-answers" }],
        standing: "accepted",
        reason: { text: "stub with vi.fn", standing: "accepted" },
        examples: [],
      },
    },
    { name: "an example that answers no form", kind: "example", facts: { answers: [] } },
    { name: "a missing fact", kind: "rule", facts: { principle: "tests-are-ours" } },
    { name: "engines, which the pieces give", kind: "check", facts: { engines: ["walker"] } },
    {
      name: "a format of today, which the version 1 names give",
      kind: "record-kind",
      facts: { phrase: "debt", todaysFormat: "file-carve-out" },
    },
    {
      name: "a standing that is neither accepted nor proposed",
      kind: "rule",
      facts: { principle: "p", standing: "maybe" },
    },
    {
      name: "a term word that is not one capitalised word",
      kind: "term",
      facts: { kind: "name-ending", word: "of" },
    },
    {
      name: "a plain word that keeps names ending in it",
      kind: "term",
      facts: { kind: "plain-word", word: "Over", notEndingIn: ["CarriedOver"] },
    },
    {
      name: "a name ending kept for no name",
      kind: "term",
      facts: { kind: "name-ending", word: "Over", notEndingIn: [] },
    },
    {
      name: "a term of no kind Hone knows",
      kind: "term",
      facts: { kind: "verb", word: "Read" },
    },
    {
      name: "a clause, which the version 1 names give",
      kind: "check",
      facts: { clause: "CD-17#clock-sources" },
    },
    {
      name: "forms, which the pieces give",
      kind: "check",
      facts: { forms: ["a-let"] },
    },
    {
      name: "a named ban list that is empty",
      kind: "rule",
      facts: { principle: "p", standing: "accepted", namedBans: [] },
    },
    { name: "facts that are no object", kind: "principle", facts: ["x"] },
    {
      name: "a lens list that is empty",
      kind: "rule",
      facts: { principle: "p", standing: "accepted", lenses: [] },
    },
    {
      name: "a lens Hone has no method for",
      kind: "principle",
      facts: { lenses: ["defended-on-intent"] },
    },
    {
      name: "a lens given alone rather than as a list",
      kind: "rule",
      facts: { principle: "p", standing: "accepted", lens: "naming" },
    },
  ])("refuses $name", ({ kind, facts }) => {
    const itemFacts = createItemFacts({ kind, facts });

    expect(itemFacts).toEqual({ outcome: "failed", error: expect.any(String) });
  });

  it.each(REVIEW_LENSES)("takes the review lens %s on a rule", (lens) => {
    const facts = { principle: "p", standing: "accepted", lenses: [lens] };

    const itemFacts = createItemFacts({ kind: "rule", facts });

    expect(itemFacts).toEqual({ outcome: "ok", value: { kind: "rule", facts } });
  });

  it("refuses a lens by its version 1 name and lists the lenses it now takes", () => {
    const facts = { principle: "p", standing: "accepted", lenses: ["di-discipline"] };

    const itemFacts = createItemFacts({ kind: "rule", facts });

    expect(itemFacts).toEqual({
      outcome: "failed",
      error: expect.stringContaining('"ports-handed-in"|"test-structure"'),
    });
  });
});
