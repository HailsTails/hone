import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { findFormBinding, listBoundFormFinders } from "./bound-form-finders.ts";
import { findOneTestConstantForm } from "./one-test-constant.ts";
import { findPartialMatchForm } from "./partial-match.ts";
import type { TestBodyForm } from "./test-body-logic.ts";
import { findTestStepForm } from "./test-steps.ts";

describe("findFormBinding", () => {
  it("gives the binding whose check owns the form", () => {
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const binding: CheckBinding = {
      address: "value-built-twice#test-body",
      ruleSet: "hone",
      engine: "walker",
      edition: edition.value,
      forms: { "a-call-repeated-with-the-same-arguments": "value-built-twice#test-body" },
      anchor: { kind: "file" },
      pieceRoot: "/install/test-body",
      settingValues: {},
      settings: { module: "test-body-logic.ts" },
    };
    const form: TestBodyForm = {
      introducedIn: "2",
      describes: "logic",
      remedy: { fix: "Build it once.", form: "a-call-repeated-with-the-same-arguments" },
    };

    const owner = findFormBinding({ bindings: [binding], form });

    expect(owner).toBe(binding);
  });

  it("gives no binding when its check runs an edition older than the form", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding: CheckBinding = {
      address: "value-built-twice#test-body",
      ruleSet: "hone",
      engine: "walker",
      edition: edition.value,
      forms: { "a-call-repeated-with-the-same-arguments": "value-built-twice#test-body" },
      anchor: { kind: "file" },
      pieceRoot: "/install/test-body",
      settingValues: {},
      settings: { module: "test-body-logic.ts" },
    };
    const form: TestBodyForm = {
      introducedIn: "2",
      describes: "logic",
      remedy: { fix: "Build it once.", form: "a-call-repeated-with-the-same-arguments" },
    };

    const owner = findFormBinding({ bindings: [binding], form });

    expect(owner).toBeUndefined();
  });
});

describe("listBoundFormFinders", () => {
  it("lists only the finders whose forms a binding owns", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const forms = {
      "branching-with-if": "branch-in-a-test#test-body",
      "arrange-and-act-in-one-paragraph": "test-steps-run-together#test-body",
      "a-call-repeated-with-the-same-arguments": "value-built-twice#test-body",
      "a-partial-object-match": "part-of-a-value-asserted#test-body",
    } as const;
    const shared = {
      ruleSet: "hone",
      engine: "walker",
      edition: edition.value,
      forms,
      anchor: { kind: "file" },
      pieceRoot: "/install/test-body",
      settingValues: {},
      settings: { module: "test-body-logic.ts" },
    } as const;

    const finders = listBoundFormFinders({
      bindings: [
        { ...shared, address: "branch-in-a-test#test-body" },
        { ...shared, address: "test-steps-run-together#test-body" },
        { ...shared, address: "part-of-a-value-asserted#test-body" },
      ],
    });

    expect(finders).toEqual([findTestStepForm, findPartialMatchForm]);
  });

  it("lists only the one-test constant finder when a binding owns only its form", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding: CheckBinding = {
      address: "value-outside-its-test#test-body",
      ruleSet: "hone",
      engine: "walker",
      edition: edition.value,
      forms: { "a-module-constant-one-test-reads": "value-outside-its-test#test-body" },
      anchor: { kind: "file" },
      pieceRoot: "/install/test-body",
      settingValues: {},
      settings: { module: "test-body-logic.ts" },
    };

    const finders = listBoundFormFinders({ bindings: [binding] });

    expect(finders).toEqual([findOneTestConstantForm]);
  });

  it("lists the partial match finder when a binding owns only the type-only form", () => {
    const edition = createEdition("5");
    assert(edition.outcome === "ok");
    const binding: CheckBinding = {
      address: "part-of-a-value-asserted#test-body",
      ruleSet: "hone",
      engine: "walker",
      edition: edition.value,
      forms: { "a-type-only-match": "part-of-a-value-asserted#test-body" },
      anchor: { kind: "file" },
      pieceRoot: "/install/test-body",
      settingValues: {},
      settings: { module: "test-body-logic.ts" },
    };

    const finders = listBoundFormFinders({ bindings: [binding] });

    expect(finders).toEqual([findPartialMatchForm]);
  });
});
