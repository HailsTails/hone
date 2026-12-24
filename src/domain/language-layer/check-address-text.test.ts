import { assert, describe, expect, it } from "vitest";

import { createCatalogueName } from "./catalogue-name.ts";
import {
  CHECK_ADDRESS_FORM,
  CHECK_ADDRESS_SEPARATOR,
  mapCheckNamesToAddressText,
  mapCheckToAddressText,
  mapTextToCheckNames,
  createCheckNames,
} from "./check-address-text.ts";

describe("mapCheckToAddressText", () => {
  it("spells a check's address as its symptom, the address separator and its name", () => {
    const check = { name: "class-keyword", symptom: { name: "authored-class-or-this" } };

    const address = mapCheckToAddressText({ check });

    expect(address).toBe("authored-class-or-this#class-keyword");
  });

  it("uses the one address separator", () => {
    expect(CHECK_ADDRESS_SEPARATOR).toBe("#");
  });
});

describe("CHECK_ADDRESS_FORM", () => {
  it("spells the form an address is written in with a placeholder for each name", () => {
    expect(CHECK_ADDRESS_FORM).toBe("<symptom>#<check>");
  });
});

describe("mapTextToCheckNames", () => {
  it("reads both names from a check address", () => {
    const text = "authored-class-or-this#class-keyword";

    const names = mapTextToCheckNames({ text });

    expect(names).toEqual({ symptom: "authored-class-or-this", check: "class-keyword" });
  });

  it("formats the parsed names as a check address", () => {
    const symptom = createCatalogueName("authored-class-or-this");
    assert(symptom.outcome === "ok");
    const check = createCatalogueName("class-keyword");
    assert(check.outcome === "ok");

    const address = mapCheckNamesToAddressText({ symptom: symptom.value, check: check.value });

    expect(address).toBe("authored-class-or-this#class-keyword");
  });

  it("refuses a trailing segment", () => {
    const text = "authored-class-or-this#class-keyword#extra";

    const names = mapTextToCheckNames({ text });

    expect(names).toBeUndefined();
  });
});

describe("createCheckNames", () => {
  it("holds a symptom name and a check name that are both catalogue names", () => {
    const parts = { symptom: "authored-class-or-this", check: "class-keyword" };

    const names = createCheckNames(parts);

    expect(names).toEqual({ symptom: "authored-class-or-this", check: "class-keyword" });
  });

  it.each([
    {
      name: "refuses a symptom that is not a catalogue name",
      symptom: "Authored",
      check: "class-keyword",
    },
    {
      name: "refuses a check that is not a catalogue name",
      symptom: "authored-class-or-this",
      check: "class#keyword",
    },
  ] as const)("$name", ({ symptom, check }) => {
    const parts = { symptom, check };

    const names = createCheckNames(parts);

    expect(names).toBeUndefined();
  });
});
