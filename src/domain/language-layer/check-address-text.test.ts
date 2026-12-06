import { assert, describe, expect, it } from "vitest";

import { createCatalogueName } from "./catalogue-name.ts";
import {
  CHECK_ADDRESS_SEPARATOR,
  checkAddressOfNames,
  checkAddressTextOf,
  checkNamesOf,
} from "./check-address-text.ts";

describe("checkAddressTextOf", () => {
  it("spells a check's address as its symptom, the address separator and its name", () => {
    const check = { name: "class-keyword", symptom: { name: "authored-class-or-this" } };

    const address = checkAddressTextOf({ check });

    expect(address).toBe("authored-class-or-this#class-keyword");
  });

  it("uses the one address separator", () => {
    expect(CHECK_ADDRESS_SEPARATOR).toBe("#");
  });
});

describe("checkNamesOf", () => {
  it("reads both names from a check address", () => {
    const text = "authored-class-or-this#class-keyword";

    const names = checkNamesOf({ text });

    expect(names).toEqual({ symptom: "authored-class-or-this", check: "class-keyword" });
  });

  it("formats the parsed names as a check address", () => {
    const symptom = createCatalogueName("authored-class-or-this");
    assert(symptom.outcome === "ok");
    const check = createCatalogueName("class-keyword");
    assert(check.outcome === "ok");

    const address = checkAddressOfNames({ symptom: symptom.value, check: check.value });

    expect(address).toBe("authored-class-or-this#class-keyword");
  });

  it("refuses a trailing segment", () => {
    const text = "authored-class-or-this#class-keyword#extra";

    const names = checkNamesOf({ text });

    expect(names).toBeUndefined();
  });
});
