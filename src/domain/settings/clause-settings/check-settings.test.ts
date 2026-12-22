import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../rule-set/create-edition.ts";
import type { ClauseSettingDeclarations } from "../../rule-set/rule-set-types.ts";
import type { GivenCheckSettings } from "../settings-file.ts";
import { type SettledCheckSettings, settledCheckSettings } from "./check-settings.ts";

const CONFINED: ClauseSettingDeclarations = { confinedOutsideDependencies: { default: [] } };

const MODE: ClauseSettingDeclarations = {
  mode: { default: "strict", choices: ["strict", "loose"] },
};

const ADDRESS = "outside-import-past-a-boundary#import-or-require";

const givenOn = (values: GivenCheckSettings["values"]): GivenCheckSettings => ({
  address: { ruleSet: "hone", check: ADDRESS },
  values,
});

describe("settledCheckSettings", () => {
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

    const settled = settledCheckSettings({
      given: undefined,
      declarations: CONFINED,
      editions,
      checkEditions: "pinned",
    });

    expect(settled).toEqual<{ readonly outcome: "ok"; readonly value: SettledCheckSettings }>({
      outcome: "ok",
      value: { clauseSettings: { confinedOutsideDependencies: [] }, edition: first.value },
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

    const settled = settledCheckSettings({
      given: undefined,
      declarations: {},
      editions,
      checkEditions: "latest",
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: { clauseSettings: {}, edition: second.value },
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

    const settled = settledCheckSettings({
      given: givenOn({ edition: "2" }),
      declarations: {},
      editions,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: { clauseSettings: {}, edition: second.value },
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

    const settled = settledCheckSettings({
      given: givenOn({ confinedOutsideDependencies: ["uuid"] }),
      declarations: CONFINED,
      editions,
      checkEditions: "pinned",
    });

    expect(settled).toEqual({
      outcome: "ok",
      value: { clauseSettings: { confinedOutsideDependencies: ["uuid"] }, edition: first.value },
    });
  });

  it.each([
    {
      name: "an edition the piece does not declare",
      createGiven: (): GivenCheckSettings["values"] => ({ edition: "3" }),
      declarations: {},
      refusal: `checkSettings for ${ADDRESS}: edition must be one of "1", "2"`,
    },
    {
      name: "a setting on a check whose piece takes none",
      createGiven: (): GivenCheckSettings["values"] => ({ mode: "strict" }),
      declarations: {},
      refusal: `checkSettings for ${ADDRESS}: its check takes no settings`,
    },
    {
      name: "a setting the piece does not declare, naming those it takes in version 2's words",
      createGiven: (): GivenCheckSettings["values"] => ({ mode: "strict" }),
      declarations: CONFINED,
      refusal: `checkSettings for ${ADDRESS}: its check takes no mode; it takes confinedOutsideDependencies`,
    },
    {
      name: "a setting of another kind than its default",
      createGiven: (): GivenCheckSettings["values"] => ({ confinedOutsideDependencies: 3 }),
      declarations: CONFINED,
      refusal: `checkSettings for ${ADDRESS}: confinedOutsideDependencies must be an array, as its default is`,
    },
    {
      name: "a setting outside its choices",
      createGiven: (): GivenCheckSettings["values"] => ({ mode: "lax" }),
      declarations: MODE,
      refusal: `checkSettings for ${ADDRESS}: mode must be one of "strict", "loose"`,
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

    const settled = settledCheckSettings({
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
