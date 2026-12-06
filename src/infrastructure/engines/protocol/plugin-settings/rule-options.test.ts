import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { optionsByEditionSchema, ruleOptionsOf } from "./rule-options.ts";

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
