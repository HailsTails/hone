import { assert, describe, expect, it } from "vitest";

import {
  type ClauseAddressParts,
  clauseAddressOf,
  clauseAddressPartsOf,
  clauseAddressText,
  createClauseIndex,
  createGroupedClauseIndex,
  createMemberClauseIndex,
  findFirstOfEachDiscipline,
  findRepeatedClauses,
  readClauseEntries,
  readClauseEntry,
  compareClauseAddresses,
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

describe("compareClauseAddresses", () => {
  it.each<{
    readonly name: string;
    readonly left: string;
    readonly right: string;
    readonly same: "same" | "different";
  }>([
    { name: "is the same for equal parts", left: "CD-1#casts", right: "CD-1#casts", same: "same" },
    {
      name: "is the same with Hone's rule set named or not",
      left: "CD-1#casts",
      right: "hone/CD-1#casts",
      same: "same",
    },
    {
      name: "is the same in one team's rule set",
      left: "acme/CD-1#casts",
      right: "acme/CD-1#casts",
      same: "same",
    },
    {
      name: "differs by rule set",
      left: "CD-1#casts",
      right: "acme/CD-1#casts",
      same: "different",
    },
    {
      name: "differs between teams",
      left: "acme/CD-1#casts",
      right: "beta/CD-1#casts",
      same: "different",
    },
    { name: "differs by discipline", left: "CD-1#casts", right: "CD-2#casts", same: "different" },
    { name: "differs by clause", left: "CD-1#casts", right: "CD-1#loops", same: "different" },
  ])("$name", ({ left, right, same }) => {
    const leftAddress = clauseAddressOf({ text: left });
    assert(leftAddress !== "not-a-clause-address");
    const rightAddress = clauseAddressOf({ text: right });
    assert(rightAddress !== "not-a-clause-address");

    const compared = compareClauseAddresses({ left: leftAddress, right: rightAddress });

    expect(compared).toBe(same);
  });
});

describe("readClauseEntry", () => {
  it("reads the entry held under a clause with the same parts", () => {
    const held = clauseAddressOf({ text: "acme/CD-1#casts" });
    assert(held !== "not-a-clause-address");
    const index = createClauseIndex({ entries: [[held, "the casts entry"]] });

    const entry = readClauseEntry({ index, clause: { ...held } });

    expect(entry).toBe("the casts entry");
  });

  it("reads the later entry of a clause given twice", () => {
    const casts = clauseAddressOf({ text: "CD-1#casts" });
    assert(casts !== "not-a-clause-address");
    const index = createClauseIndex({
      entries: [
        [casts, "earlier"],
        [casts, "later"],
      ],
    });

    const entry = readClauseEntry({ index, clause: casts });

    expect(entry).toBe("later");
  });

  it.each<{ readonly name: string; readonly asked: string }>([
    { name: "reads nothing for the same names in another rule set", asked: "acme/CD-1#casts" },
    { name: "reads nothing for the same clause in another discipline", asked: "CD-2#casts" },
    { name: "reads nothing for another clause of the discipline", asked: "CD-1#loops" },
  ])("$name", ({ asked }) => {
    const held = clauseAddressOf({ text: "CD-1#casts" });
    assert(held !== "not-a-clause-address");
    const clause = clauseAddressOf({ text: asked });
    assert(clause !== "not-a-clause-address");
    const index = createClauseIndex({ entries: [[held, "Hone's casts"]] });

    const entry = readClauseEntry({ index, clause });

    expect(entry).toBeUndefined();
  });
});

describe("readClauseEntries", () => {
  it("reads one entry per clause in the order each clause was first given", () => {
    const casts = clauseAddressOf({ text: "CD-1#casts" });
    assert(casts !== "not-a-clause-address");
    const loops = clauseAddressOf({ text: "CD-15#loops" });
    assert(loops !== "not-a-clause-address");
    const index = createClauseIndex({
      entries: [
        [casts, "first casts"],
        [loops, "loops"],
        [casts, "second casts"],
      ],
    });

    const entries = readClauseEntries({ index });

    expect(entries).toEqual(["second casts", "loops"]);
  });
});

describe("createGroupedClauseIndex", () => {
  it("holds under each clause the items of that clause in their order", () => {
    const casts = clauseAddressOf({ text: "CD-1#casts" });
    assert(casts !== "not-a-clause-address");
    const loops = clauseAddressOf({ text: "CD-15#loops" });
    assert(loops !== "not-a-clause-address");
    const firstCast = { clause: casts, file: "a.ts" };
    const loop = { clause: loops, file: "b.ts" };
    const secondCast = { clause: casts, file: "c.ts" };
    const index = createGroupedClauseIndex({ members: [firstCast, loop, secondCast] });

    const castItems = readClauseEntry({ index, clause: casts });

    expect(castItems).toEqual([firstCast, secondCast]);
  });
});

describe("createMemberClauseIndex", () => {
  it("holds each member under its own clause", () => {
    const casts = clauseAddressOf({ text: "CD-1#casts" });
    assert(casts !== "not-a-clause-address");
    const loops = clauseAddressOf({ text: "acme/CD-15#loops" });
    assert(loops !== "not-a-clause-address");
    const cast = { clause: casts, choice: "walker" };
    const loop = { clause: loops, choice: "not-run" };
    const index = createMemberClauseIndex({ members: [cast, loop] });

    const entries = readClauseEntries({ index });

    expect(entries).toEqual([cast, loop]);
  });
});

describe("findRepeatedClauses", () => {
  it("finds each later clause with the same parts as an earlier one", () => {
    const bare = clauseAddressOf({ text: "CD-1#casts" });
    assert(bare !== "not-a-clause-address");
    const owned = clauseAddressOf({ text: "hone/CD-1#casts" });
    assert(owned !== "not-a-clause-address");
    const team = clauseAddressOf({ text: "acme/CD-1#casts" });
    assert(team !== "not-a-clause-address");

    const repeated = findRepeatedClauses({ clauses: [bare, team, owned, bare] });

    expect(repeated).toEqual([owned, bare]);
  });
});

describe("findFirstOfEachDiscipline", () => {
  it("keeps the first member of each discipline of each rule set", () => {
    const casts = clauseAddressOf({ text: "CD-1#casts" });
    assert(casts !== "not-a-clause-address");
    const teamCasts = clauseAddressOf({ text: "acme/CD-1#casts" });
    assert(teamCasts !== "not-a-clause-address");
    const names = clauseAddressOf({ text: "CD-1#names" });
    assert(names !== "not-a-clause-address");
    const loops = clauseAddressOf({ text: "CD-15#loops" });
    assert(loops !== "not-a-clause-address");
    const cast = { clause: casts };
    const teamCast = { clause: teamCasts };
    const loop = { clause: loops };

    const firsts = findFirstOfEachDiscipline({
      members: [cast, teamCast, { clause: names }, loop],
    });

    expect(firsts).toEqual([cast, teamCast, loop]);
  });
});
