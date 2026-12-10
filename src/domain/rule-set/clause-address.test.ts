import { assert, describe, expect, it } from "vitest";

import {
  type ClauseAddressParts,
  clauseAddressOf,
  clauseAddressPartsOf,
  clauseAddressText,
} from "./clause-address.ts";
import { createClauseId } from "./create-clause-id.ts";
import { createDisciplineId } from "./create-discipline-id.ts";
import { createRuleSetName } from "./create-rule-set-name.ts";

describe("clauseAddressText", () => {
  it("writes an address in Hone's own rule set without an owner", () => {
    const discipline = createDisciplineId("CD-1");
    assert(discipline.outcome === "ok");
    const clause = createClauseId("casts");
    assert(clause.outcome === "ok");

    const text = clauseAddressText({
      address: { ruleSet: "hone", discipline: discipline.value, clause: clause.value },
    });

    expect(text).toBe("CD-1#casts");
  });

  it("writes an address in a team's rule set after its owner", () => {
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const discipline = createDisciplineId("CD-1");
    assert(discipline.outcome === "ok");
    const clause = createClauseId("casts");
    assert(clause.outcome === "ok");

    const text = clauseAddressText({
      address: {
        ruleSet: { name: name.value },
        discipline: discipline.value,
        clause: clause.value,
      },
    });

    expect(text).toBe("acme/CD-1#casts");
  });
});

describe("clauseAddressOf", () => {
  it.each<readonly [string, ClauseAddressParts | "not-a-clause-address"]>([
    ["CD-1#casts", { ruleSet: "hone", discipline: "CD-1", clause: "casts" }],
    ["hone/CD-1#casts", { ruleSet: "hone", discipline: "CD-1", clause: "casts" }],
    ["acme/CD-1#casts", { ruleSet: { name: "acme" }, discipline: "CD-1", clause: "casts" }],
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
