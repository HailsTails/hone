import { describe, expect, it } from "vitest";

import type { ClauseAddress } from "./clause-address-types.ts";
import {
  type ClauseAddressParts,
  clauseAddressOf,
  clauseAddressPartsOf,
  clauseAddressText,
} from "./clause-address.ts";
import { clauseIdOf } from "./clause-id-of.ts";
import { disciplineIdOf } from "./discipline-id-of.ts";
import { ruleSetNameOf } from "./rule-set-name-of.ts";

describe("clauseAddressText", () => {
  it("writes an address in Hone's own rule set without an owner", () => {
    const address: ClauseAddress = {
      ruleSet: "hone",
      discipline: disciplineIdOf("CD-1"),
      clause: clauseIdOf("casts"),
    };

    const text = clauseAddressText({ address });

    expect(text).toBe("CD-1#casts");
  });

  it("writes an address in a team's rule set after its owner", () => {
    const address: ClauseAddress = {
      ruleSet: { name: ruleSetNameOf("acme") },
      discipline: disciplineIdOf("CD-1"),
      clause: clauseIdOf("casts"),
    };

    const text = clauseAddressText({ address });

    expect(text).toBe("acme/CD-1#casts");
  });
});

describe("clauseAddressOf", () => {
  it.each<readonly [string, ClauseAddress | "not-a-clause-address"]>([
    [
      "CD-1#casts",
      { ruleSet: "hone", discipline: disciplineIdOf("CD-1"), clause: clauseIdOf("casts") },
    ],
    [
      "hone/CD-1#casts",
      { ruleSet: "hone", discipline: disciplineIdOf("CD-1"), clause: clauseIdOf("casts") },
    ],
    [
      "acme/CD-1#casts",
      {
        ruleSet: { name: ruleSetNameOf("acme") },
        discipline: disciplineIdOf("CD-1"),
        clause: clauseIdOf("casts"),
      },
    ],
    ["Acme/CD-1#casts", "not-a-clause-address"],
    ["acme/cd-1#casts", "not-a-clause-address"],
    ["CD-1", "not-a-clause-address"],
  ])("reads %s", (text, expected) => {
    const address = clauseAddressOf({ text });

    expect(address).toEqual(expected);
  });
});

describe("clauseAddressPartsOf", () => {
  it.each<readonly [string, ClauseAddressParts | "not-a-clause-address"]>([
    ["CD-1#casts", { ruleSet: "hone", discipline: "CD-1", clause: "casts" }],
    ["hone/CD-1#casts", { ruleSet: "hone", discipline: "CD-1", clause: "casts" }],
    ["acme/CD-1#casts", { ruleSet: { name: "acme" }, discipline: "CD-1", clause: "casts" }],
    ["Acme/x#y", { ruleSet: { name: "Acme" }, discipline: "x", clause: "y" }],
    ["CD-1", "not-a-clause-address"],
  ])("reads %s", (text, expected) => {
    const parts = clauseAddressPartsOf({ text });

    expect(parts).toEqual(expected);
  });
});
