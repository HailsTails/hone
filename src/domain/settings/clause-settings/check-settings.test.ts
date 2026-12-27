import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../rule-set/create-edition.ts";
import type { GivenCheckSettings } from "../settings-file.ts";
import type { CheckSettingDeclarations } from "./check-setting-declarations.ts";
import { type SettledCheckSettings, createSettledCheckSettings } from "./check-settings.ts";

const CONFINED: CheckSettingDeclarations = {
  confinedOutsideDependencies: {
    declared: { kind: "text-list", default: [] },
    default: { kind: "text-list", value: [] },
  },
};

const TRACKERS: CheckSettingDeclarations = {
  trackerPatterns: {
    declared: { kind: "pattern-list", default: [] },
    default: { kind: "pattern-list", value: [] },
  },
};

const MODE: CheckSettingDeclarations = {
  mode: {
    declared: { default: "strict", choices: ["strict", "loose"] },
    default: { kind: "value", value: "strict" },
  },
};

const ADDRESS = "outside-import-past-a-boundary#import-or-require";

const givenOn = (values: GivenCheckSettings["values"]): GivenCheckSettings => ({
  address: { ruleSet: "hone", check: ADDRESS },
  values,
});

describe("createSettledCheckSettings", () => {
  it("gives the piece's defaults and its default edition when no settings are given", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const editions = {
      declared: [first.value, second.value],
      default: first.value,
      latest: second.value,
    };

    const settled = createSettledCheckSettings({
      given: undefined,
      declarations: CONFINED,
      editions,
      checkEditions: "pinned",
    });

    expect(settled).toEqual<{ readonly outcome: "ok"; readonly value: SettledCheckSettings }>({
      outcome: "ok",
      value: {
        checkSettings: { confinedOutsideDependencies: { kind: "text-list", value: [] } },
        edition: first.value,
      },
    });
  });

  it("gives the latest edition when the file takes the latest", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const editions = {
      declared: [first.value, second.value],
      default: first.value,
      latest: second.value,
    };

    const settled = createSettledCheckSettings({
      given: undefined,
      declarations: {},
      editions,
      checkEditions: "latest",
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: { checkSettings: {}, edition: second.value },
    });
  });

  it("pins the edition given and leaves it out of the piece's settings", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const editions = {
      declared: [first.value, second.value],
      default: first.value,
      latest: second.value,
    };

    const settled = createSettledCheckSettings({
      given: givenOn({ edition: "2" }),
      declarations: {},
      editions,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: { checkSettings: {}, edition: second.value },
    });
  });

  it("hands the confined outside dependencies to the piece under the name it reads", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const editions = {
      declared: [first.value, second.value],
      default: first.value,
      latest: second.value,
    };

    const settled = createSettledCheckSettings({
      given: givenOn({ confinedOutsideDependencies: ["uuid"] }),
      declarations: CONFINED,
      editions,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: {
        checkSettings: { confinedOutsideDependencies: { kind: "text-list", value: ["uuid"] } },
        edition: first.value,
      },
    });
  });

  it("compiles the tracker patterns given into the patterns the piece reads", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const editions = { declared: [first.value], default: first.value, latest: first.value };

    const settled = createSettledCheckSettings({
      given: givenOn({ trackerPatterns: ["^\\(OPS-\\d+\\)$"] }),
      declarations: TRACKERS,
      editions,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: {
        checkSettings: { trackerPatterns: { kind: "pattern-list", value: [/^\(OPS-\d+\)$/] } },
        edition: first.value,
      },
    });
  });

  it("keeps the default of a setting the file leaves out", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const editions = { declared: [first.value], default: first.value, latest: first.value };

    const settled = createSettledCheckSettings({
      given: givenOn({ mode: "loose" }),
      declarations: { ...MODE, ...CONFINED },
      editions,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: {
        checkSettings: {
          mode: { kind: "value", value: "loose" },
          confinedOutsideDependencies: { kind: "text-list", value: [] },
        },
        edition: first.value,
      },
    });
  });

  it("keeps a value setting given within its choices", () => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const editions = { declared: [first.value], default: first.value, latest: first.value };

    const settled = createSettledCheckSettings({
      given: givenOn({ mode: "loose" }),
      declarations: MODE,
      editions,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: { checkSettings: { mode: { kind: "value", value: "loose" } }, edition: first.value },
    });
  });

  it.each([
    {
      name: "an edition the piece does not declare",
      createGiven: (): GivenCheckSettings["values"] => ({ edition: "3" }),
      declarations: {},
      refusal: {
        kind: "check-setting-refused",
        check: ADDRESS,
        refusal: { kind: "edition-undeclared", declared: ["1", "2"] },
      },
    },
    {
      name: "a setting on a check whose piece takes none",
      createGiven: (): GivenCheckSettings["values"] => ({ mode: "strict" }),
      declarations: {},
      refusal: {
        kind: "check-setting-refused",
        check: ADDRESS,
        refusal: { kind: "settings-not-taken" },
      },
    },
    {
      name: "a setting the piece does not declare, naming those it takes",
      createGiven: (): GivenCheckSettings["values"] => ({ mode: "strict" }),
      declarations: CONFINED,
      refusal: {
        kind: "check-setting-refused",
        check: ADDRESS,
        refusal: {
          kind: "setting-not-taken",
          setting: "mode",
          taken: ["confinedOutsideDependencies"],
        },
      },
    },
    {
      name: "a value setting of another JSON kind than its default",
      createGiven: (): GivenCheckSettings["values"] => ({ mode: 3 }),
      declarations: MODE,
      refusal: {
        kind: "check-setting-refused",
        check: ADDRESS,
        refusal: { kind: "setting-of-another-kind", setting: "mode", expected: "string" },
      },
    },
    {
      name: "a text list that is not a list",
      createGiven: (): GivenCheckSettings["values"] => ({ confinedOutsideDependencies: "uuid" }),
      declarations: CONFINED,
      refusal: {
        kind: "check-setting-refused",
        check: ADDRESS,
        refusal: { kind: "not-a-text-list", setting: "confinedOutsideDependencies" },
      },
    },
    {
      name: "a text list holding empty text",
      createGiven: (): GivenCheckSettings["values"] => ({ confinedOutsideDependencies: [""] }),
      declarations: CONFINED,
      refusal: {
        kind: "check-setting-refused",
        check: ADDRESS,
        refusal: { kind: "not-a-text-list", setting: "confinedOutsideDependencies" },
      },
    },
    {
      name: "a pattern that does not compile",
      createGiven: (): GivenCheckSettings["values"] => ({ trackerPatterns: ["("] }),
      declarations: TRACKERS,
      refusal: {
        kind: "check-setting-refused",
        check: ADDRESS,
        refusal: {
          kind: "not-a-pattern",
          setting: "trackerPatterns",
          entry: "(",
          engine: { kind: "parser-text", parser: "regular-expression", text: expect.any(String) },
        },
      },
    },
    {
      name: "a setting outside its choices",
      createGiven: (): GivenCheckSettings["values"] => ({ mode: "lax" }),
      declarations: MODE,
      refusal: {
        kind: "check-setting-refused",
        check: ADDRESS,
        refusal: { kind: "setting-not-a-choice", setting: "mode", choices: ["strict", "loose"] },
      },
    },
  ] as const)("refuses $name", ({ createGiven, declarations, refusal }) => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const editions = {
      declared: [first.value, second.value],
      default: first.value,
      latest: second.value,
    };

    const settled = createSettledCheckSettings({
      given: givenOn(createGiven()),
      declarations,
      editions,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "failed",
      error: refusal,
    });
  });
});
