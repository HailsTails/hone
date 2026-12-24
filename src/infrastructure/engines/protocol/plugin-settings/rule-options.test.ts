import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import {
  createByEditionSchema,
  mapEditionToReachedEdition,
  mapEditionToSetting,
  optionsByEditionSchema,
  ruleOptionsOf,
  ruleOptionsSchema,
} from "./rule-options.ts";

describe("ruleOptionsOf", () => {
  it("uses the latest options the requested edition reaches", () => {
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const tenthEdition = createEdition("10");
    assert(tenthEdition.outcome === "ok");
    const edition11 = createEdition("11");
    assert(edition11.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = {
      options: ["base"],
      optionsByEdition: new Map([
        [secondEdition.value, ["edition-two"]],
        [tenthEdition.value, ["edition-ten"]],
      ]),
    };

    const selected = ruleOptionsOf({ settings, edition: edition11.value });
    const defaultOptions = ruleOptionsOf({ settings, edition: firstEdition.value });

    expect(selected).toEqual(["edition-ten"]);
    expect(defaultOptions).toEqual(["base"]);
  });

  it("refuses a per-edition options key that is not an edition", () => {
    const parsed = optionsByEditionSchema.safeParse({ zero: [] });

    expect(parsed.success).toBe(false);
  });
});

describe("mapEditionToReachedEdition", () => {
  it.each([
    { edition: "1", reached: undefined },
    { edition: "3", reached: "3" },
    { edition: "9", reached: "3" },
    { edition: "10", reached: "10" },
    { edition: "12", reached: "10" },
  ] as const)(
    "gives edition $edition the latest declared edition it reaches",
    ({ edition, reached }) => {
      const third = createEdition("3");
      assert(third.outcome === "ok");
      const tenth = createEdition("10");
      assert(tenth.outcome === "ok");
      const requested = createEdition(edition);
      assert(requested.outcome === "ok");
      const byEdition = new Map([
        [tenth.value, "tenth"],
        [third.value, "third"],
      ]);

      const selected = mapEditionToReachedEdition({ byEdition, edition: requested.value });

      expect(selected).toBe(reached);
    },
  );

  it("gives no edition when none is declared", () => {
    const third = createEdition("3");
    assert(third.outcome === "ok");

    const selected = mapEditionToReachedEdition({ byEdition: undefined, edition: third.value });

    expect(selected).toBeUndefined();
  });
});

describe("mapEditionToSetting", () => {
  it.each([
    { edition: "1", setting: undefined },
    { edition: "3", setting: "third" },
    { edition: "9", setting: "third" },
    { edition: "10", setting: "tenth" },
    { edition: "12", setting: "tenth" },
  ] as const)("gives edition $edition the latest setting it reaches", ({ edition, setting }) => {
    const third = createEdition("3");
    assert(third.outcome === "ok");
    const tenth = createEdition("10");
    assert(tenth.outcome === "ok");
    const requested = createEdition(edition);
    assert(requested.outcome === "ok");
    const byEdition = new Map([
      [tenth.value, "tenth"],
      [third.value, "third"],
    ]);

    const selected = mapEditionToSetting({ byEdition, edition: requested.value });

    expect(selected).toBe(setting);
  });

  it("gives no setting when none is declared", () => {
    const third = createEdition("3");
    assert(third.outcome === "ok");

    const selected = mapEditionToSetting({ byEdition: undefined, edition: third.value });

    expect(selected).toBeUndefined();
  });
});

describe("createByEditionSchema", () => {
  it("reads each edition's setting with the given schema", () => {
    const schema = createByEditionSchema({ setting: ruleOptionsSchema });

    const parsed = schema.safeParse({ "3": ["camelCase"] });

    assert(parsed.success);
    const settings = [...parsed.data];
    expect(settings).toEqual([["3", ["camelCase"]]]);
  });

  it.each([{ settings: { "3": "camelCase" } }, { settings: { three: ["camelCase"] } }])(
    "refuses $settings",
    ({ settings }) => {
      const schema = createByEditionSchema({ setting: ruleOptionsSchema });

      const parsed = schema.safeParse(settings);

      expect(parsed.success).toBe(false);
    },
  );
});
