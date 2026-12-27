import { assert, describe, expect, it, vi } from "vitest";

import { createCheckNames } from "../../../domain/language-layer/check-address-text.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import type { CatalogueFile } from "../symptom-catalogues/symptom-catalogue-wire.ts";
import {
  createCatalogueFile,
  type HeldBesideItems,
  type PlacedItem,
  type ReadCheckForms,
  readFormsOfCheckItems,
} from "./item-document.ts";

const PRINCIPLE: PlacedItem = {
  name: "tests-are-ours",
  title: "Tests are ours",
  item: { kind: "principle", facts: {} },
};

const RULE: PlacedItem = {
  name: "written-out-answers",
  title: "Written-out answers",
  item: { kind: "rule", facts: { principle: "tests-are-ours", standing: "accepted" } },
};

const DEBT: PlacedItem = {
  name: "debt",
  title: "Debt",
  item: { kind: "record-kind", facts: { phrase: "debt" } },
};

const CHECK: PlacedItem = {
  name: "clock-sources",
  title: "Clock sources",
  item: { kind: "check", within: "date-used-directly", facts: {} },
};

const createBeside = (request: { readonly clockSources: ClauseAddress }): HeldBesideItems => ({
  clauses: [
    { clause: request.clockSources, sight: { kind: "one-symptom", symptom: "date-used-directly" } },
  ],
  clauseOfCheck: new Map([["date-used-directly#clock-sources", request.clockSources]]),
  checkForms: new Map(),
  formatsOfToday: { debt: "file-carve-out" },
});

const EMPTY_FILE: CatalogueFile = {
  version: 1,
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  clauses: [],
  checks: [],
  namedBans: [],
};

const NOTHING_BESIDE: HeldBesideItems = {
  clauses: [],
  clauseOfCheck: new Map(),
  checkForms: new Map(),
  formatsOfToday: {},
};

describe("createCatalogueFile", () => {
  it("gathers each kind into its list, naming each item from its place and titling it from its heading, beside what no item holds", () => {
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const beside = createBeside({ clockSources: clockSources.value });

    const assembled = createCatalogueFile({ items: [CHECK, DEBT, RULE, PRINCIPLE], beside });

    expect(assembled).toEqual({
      outcome: "ok",
      value: {
        version: 1,
        principles: [{ name: "tests-are-ours", title: "Tests are ours" }],
        rules: [
          {
            name: "written-out-answers",
            title: "Written-out answers",
            principle: "tests-are-ours",
            standing: "accepted",
          },
        ],
        cases: [],
        recipes: [],
        recordKinds: [
          { name: "debt", title: "Debt", phrase: "debt", todaysFormat: "file-carve-out" },
        ],
        symptoms: [],
        clauses: [
          {
            clause: clockSources.value,
            sight: { kind: "one-symptom", symptom: "date-used-directly" },
          },
        ],
        checks: [
          { symptom: "date-used-directly", name: "clock-sources", clause: clockSources.value },
        ],
        namedBans: [],
      },
    });
  });

  it("gives the named bans the rules hold, and keeps them off the rules", () => {
    const banningRule: PlacedItem = {
      name: "outside-dependencies-justified",
      title: "Outside dependencies justified",
      item: {
        kind: "rule",
        facts: {
          principle: "tests-are-ours",
          standing: "accepted",
          namedBans: ["lodash", "fp-ts"],
        },
      },
    };

    const assembled = createCatalogueFile({ items: [banningRule], beside: NOTHING_BESIDE });

    expect(assembled).toEqual({
      outcome: "ok",
      value: {
        ...EMPTY_FILE,
        rules: [
          {
            name: "outside-dependencies-justified",
            title: "Outside dependencies justified",
            principle: "tests-are-ours",
            standing: "accepted",
          },
        ],
        namedBans: [{ outsideDependency: "lodash" }, { outsideDependency: "fp-ts" }],
      },
    });
  });

  it("keeps the review lenses off the principles and rules, which the lens methods read from the items themselves", () => {
    const principle: PlacedItem = {
      ...PRINCIPLE,
      item: { kind: "principle", facts: { lenses: ["zod-boundary"] } },
    };
    const rule: PlacedItem = {
      ...RULE,
      item: {
        kind: "rule",
        facts: { principle: "tests-are-ours", standing: "accepted", lenses: ["test-structure"] },
      },
    };

    const assembled = createCatalogueFile({ items: [principle, rule], beside: NOTHING_BESIDE });

    expect(assembled).toEqual({
      outcome: "ok",
      value: {
        ...EMPTY_FILE,
        principles: [{ name: "tests-are-ours", title: "Tests are ours" }],
        rules: [
          {
            name: "written-out-answers",
            title: "Written-out answers",
            principle: "tests-are-ours",
            standing: "accepted",
          },
        ],
      },
    });
  });

  it("keeps two items of one kind in the order given", () => {
    const second: PlacedItem = {
      ...PRINCIPLE,
      name: "one-place-decides",
      title: "One place decides",
    };

    const assembled = createCatalogueFile({ items: [second, PRINCIPLE], beside: NOTHING_BESIDE });

    expect(assembled).toEqual({
      outcome: "ok",
      value: {
        ...EMPTY_FILE,
        principles: [
          { name: "one-place-decides", title: "One place decides" },
          { name: "tests-are-ours", title: "Tests are ours" },
        ],
      },
    });
  });

  it("gathers each example into the recipe whose folder holds it, titled from its heading, and gives a recipe with none no list", () => {
    const check = createCheckNames({ symptom: "rebinding", check: "test-body" });
    assert(check !== undefined);
    const facts: Extract<PlacedItem["item"], { readonly kind: "recipe" }>["facts"] = {
      serves: [{ principle: "tests-are-ours" }],
      standing: "accepted",
      reason: { text: "it reads flat", standing: "accepted" },
    };
    const stub: PlacedItem = {
      name: "stub-with-vi-fn",
      title: "Stub with vi.fn",
      item: { kind: "recipe", facts },
    };
    const guard: PlacedItem = {
      name: "guard-clauses",
      title: "Guard clauses",
      item: { kind: "recipe", facts },
    };
    const aLet: PlacedItem = {
      name: "a-let",
      title: "A let",
      item: {
        kind: "example",
        within: "stub-with-vi-fn",
        facts: { answers: [{ check, form: "a-let" }] },
      },
    };

    const assembled = createCatalogueFile({ items: [aLet, guard, stub], beside: NOTHING_BESIDE });

    expect(assembled).toStrictEqual({
      outcome: "ok",
      value: {
        ...EMPTY_FILE,
        recipes: [
          { name: "guard-clauses", title: "Guard clauses", ...facts },
          {
            name: "stub-with-vi-fn",
            title: "Stub with vi.fn",
            ...facts,
            examples: [{ name: "a-let", title: "A let", answers: [{ check, form: "a-let" }] }],
          },
        ],
      },
    });
  });

  it("refuses an example in the folder of a recipe no item holds", () => {
    const stray: PlacedItem = {
      name: "a-let",
      title: "A let",
      item: { kind: "example", within: "stub-with-vi-fn", facts: { answers: [] } },
    };

    const assembled = createCatalogueFile({ items: [stray], beside: NOTHING_BESIDE });

    expect(assembled).toEqual({
      outcome: "failed",
      error: { kind: "recipe-unheld", recipe: "stub-with-vi-fn", example: "a-let" },
    });
  });

  it("gives a record kind the version 1 names leave out no format of today", () => {
    const assembled = createCatalogueFile({ items: [DEBT], beside: NOTHING_BESIDE });

    expect(assembled).toEqual({
      outcome: "ok",
      value: {
        ...EMPTY_FILE,
        recordKinds: [{ name: "debt", title: "Debt", phrase: "debt", todaysFormat: "none-yet" }],
      },
    });
  });

  it("refuses a record kind whose name is no record kind", () => {
    const assembled = createCatalogueFile({
      items: [{ ...DEBT, name: "lien" }],
      beside: NOTHING_BESIDE,
    });

    expect(assembled).toEqual({
      outcome: "failed",
      error: { kind: "record-kind-unknown", name: "lien" },
    });
  });

  it("registers a named check without a version one clause", () => {
    const assembled = createCatalogueFile({ items: [CHECK], beside: NOTHING_BESIDE });

    expect(assembled).toEqual({
      outcome: "ok",
      value: {
        ...EMPTY_FILE,
        checks: [{ symptom: "date-used-directly", name: "clock-sources" }],
      },
    });
  });

  it("gives a check the forms its piece names it for, with or without a version one clause", () => {
    const pointed: PlacedItem = {
      name: "test-body",
      title: "test-body",
      item: { kind: "check", within: "call-inside-an-assertion", facts: {} },
    };
    const beside: HeldBesideItems = {
      clauses: [],
      clauseOfCheck: new Map(),
      checkForms: new Map([["call-inside-an-assertion#test-body", ["a-call-passed-to-expect"]]]),
      formatsOfToday: {},
    };

    const assembled = createCatalogueFile({ items: [pointed, CHECK], beside });

    expect(assembled).toEqual({
      outcome: "ok",
      value: {
        version: 1,
        principles: [],
        rules: [],
        cases: [],
        recipes: [],
        recordKinds: [],
        symptoms: [],
        clauses: [],
        checks: [
          {
            symptom: "call-inside-an-assertion",
            name: "test-body",
            forms: ["a-call-passed-to-expect"],
          },
          { symptom: "date-used-directly", name: "clock-sources" },
        ],
        namedBans: [],
      },
    });
  });

  it("refuses version 1 names that give a check no item holds", () => {
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const beside = createBeside({ clockSources: clockSources.value });

    const assembled = createCatalogueFile({ items: [], beside });

    expect(assembled).toEqual({
      outcome: "failed",
      error: { kind: "check-unheld", check: "date-used-directly#clock-sources" },
    });
  });
});

describe("readFormsOfCheckItems", () => {
  it("asks for the forms of each check item only, and keeps the checks that have some", () => {
    const pointed: PlacedItem = {
      name: "test-body",
      title: "test-body",
      item: { kind: "check", within: "call-inside-an-assertion", facts: {} },
    };
    const readCheckForms = vi
      .fn<ReadCheckForms>()
      .mockReturnValueOnce({ outcome: "ok", value: ["a-call-passed-to-expect"] })
      .mockReturnValueOnce({ outcome: "ok", value: [] });

    const forms = readFormsOfCheckItems({ items: [PRINCIPLE, pointed, CHECK], readCheckForms });

    expect(forms).toEqual({
      outcome: "ok",
      value: new Map([["call-inside-an-assertion#test-body", ["a-call-passed-to-expect"]]]),
    });
    expect(readCheckForms.mock.calls).toEqual([
      [{ symptom: "call-inside-an-assertion", check: "test-body" }],
      [{ symptom: "date-used-directly", check: "clock-sources" }],
    ]);
  });

  it("fails as the forms of a check fail to read", () => {
    const readCheckForms = vi.fn<ReadCheckForms>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/install/piece.json",
        detail: { kind: "parser-text", parser: "json", text: "not JSON" },
      },
    });

    const forms = readFormsOfCheckItems({ items: [CHECK], readCheckForms });

    expect(forms).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/install/piece.json",
        detail: { kind: "parser-text", parser: "json", text: "not JSON" },
      },
    });
  });
});
