import { assert, describe, expect, it } from "vitest";

import type { ClauseAddressParts } from "./clause-address.ts";
import { createRuleSetName } from "./create-rule-set-name.ts";
import { type OwnedName, ownedNameOf, ownedNameText, sameOwnedName } from "./rule-set-identity.ts";

describe("ownedNameText", () => {
  it("gives a name of Hone's own rule set as it is", () => {
    const owned: OwnedName = { ruleSet: "hone", name: "claimed-type" };

    const text = ownedNameText(owned);

    expect(text).toBe("claimed-type");
  });

  it("puts a team's rule set before its name", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const owned = { ruleSet: { name: acme.value }, name: "claimed-type" };

    const text = ownedNameText(owned);

    expect(text).toBe("acme/claimed-type");
  });
});

describe("sameOwnedName", () => {
  it("holds two names of one rule set the same", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const left = { ruleSet: { name: acme.value }, name: "claimed-type" };
    const right = { ruleSet: { name: acme.value }, name: "claimed-type" };

    const sameness = sameOwnedName({ left, right });

    expect(sameness).toBe("same");
  });

  it("holds one name in Hone's rule set and a team's different", () => {
    const left: OwnedName = { ruleSet: "hone", name: "claimed-type" };
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const right = { ruleSet: { name: acme.value }, name: "claimed-type" };

    const sameness = sameOwnedName({ left, right });

    expect(sameness).toBe("different");
  });
});

describe("ownedNameOf", () => {
  it.each<
    readonly [
      string,
      (
        | { readonly ruleSet: ClauseAddressParts["ruleSet"]; readonly name: string }
        | "not-an-owned-name"
      ),
    ]
  >([
    ["claimed-type#casts", { ruleSet: "hone", name: "claimed-type#casts" }],
    ["hone/claimed-type#casts", { ruleSet: "hone", name: "claimed-type#casts" }],
    ["acme/claimed-type#casts", { ruleSet: { name: "acme" }, name: "claimed-type#casts" }],
    ["Acme/claimed-type", "not-an-owned-name"],
    ["acme/", "not-an-owned-name"],
    ["acme/claimed-type/casts", "not-an-owned-name"],
    ["a/b/c", "not-an-owned-name"],
    ["/x", "not-an-owned-name"],
  ])("reads %s", (text, expected) => {
    const owned = ownedNameOf({ text });

    expect(owned).toEqual(expected);
  });
});
