import { assert, describe, expect, it } from "vitest";

import type { ClauseAddressParts } from "./clause-address.ts";
import { createRuleSetName } from "./create-rule-set-name.ts";
import {
  compareRuleSets,
  createRuleSetFacts,
  createTeamRuleSet,
  mapOwnerToRuleSet,
  mapRecordsSegmentsToRuleSet,
} from "./rule-set-facts.ts";

describe("createRuleSetFacts", () => {
  it("gives Hone's own rule set no prefix, the records root, the install root and built-in checks, always read", () => {
    const ruleSet = "hone";

    const facts = createRuleSetFacts({ ruleSet });

    expect(facts).toEqual({
      ruleSet: "hone",
      owner: "hone",
      namePrefix: "",
      recordsSegments: [],
      filesRoot: "install-root",
      sharedRecordKinds: "gives",
      checks: "built-in",
      read: "always",
    });
  });

  it("gives a team's rule set its name as prefix and records folder, its declared location and its pieces, read with its checks", () => {
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const ruleSet = { name: name.value };

    const facts = createRuleSetFacts({ ruleSet });

    expect(facts).toEqual({
      ruleSet: { name: "acme" },
      owner: "acme",
      namePrefix: "acme/",
      recordsSegments: ["acme"],
      filesRoot: "declared-location",
      sharedRecordKinds: "receives",
      checks: "pieces",
      read: "with-its-checks",
    });
  });
});

describe("mapRecordsSegmentsToRuleSet", () => {
  it("reads back the rule set whose records segments it is handed", () => {
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const team = { name: name.value };
    const { recordsSegments: toolSegments } = createRuleSetFacts({ ruleSet: "hone" });
    const { recordsSegments: teamSegments } = createRuleSetFacts({ ruleSet: team });

    const readBack = {
      tool: mapRecordsSegmentsToRuleSet({ segments: toolSegments }),
      team: mapRecordsSegmentsToRuleSet({ segments: teamSegments }),
    };

    expect(readBack).toEqual({ tool: "hone", team: { name: "acme" } });
  });

  it.each([[["hone"]], [["Acme"]], [["acme", "ui"]]])(
    "reads no rule set from segments %j that no rule set's records sit under",
    (segments) => {
      const ruleSet = mapRecordsSegmentsToRuleSet({ segments });

      expect(ruleSet).toBeUndefined();
    },
  );
});

describe("createTeamRuleSet", () => {
  it.each<readonly [string, ClauseAddressParts["ruleSet"] | undefined]>([
    ["acme", { name: "acme" }],
    ["honest", { name: "honest" }],
    ["hone", undefined],
    ["hone-", undefined],
    ["hone-web", undefined],
    ["Acme", undefined],
    ["acme/ui", undefined],
  ])("reads %s", (name, expected) => {
    const ruleSet = createTeamRuleSet({ name });

    expect(ruleSet).toEqual(expected);
  });
});

describe("mapOwnerToRuleSet", () => {
  it.each<readonly [string, ClauseAddressParts["ruleSet"] | undefined]>([
    ["hone", "hone"],
    ["acme", { name: "acme" }],
    ["Acme", undefined],
  ])("reads %s", (owner, expected) => {
    const ruleSet = mapOwnerToRuleSet({ owner });

    expect(ruleSet).toEqual(expected);
  });
});

describe("compareRuleSets", () => {
  it.each<{
    readonly name: string;
    readonly left: string;
    readonly right: string;
    readonly compared: "same" | "different";
  }>([
    { name: "is the same for Hone's own rule set", left: "hone", right: "hone", compared: "same" },
    { name: "is the same for one team", left: "acme", right: "acme", compared: "same" },
    { name: "differs between Hone and a team", left: "hone", right: "acme", compared: "different" },
    { name: "differs between teams", left: "acme", right: "beta", compared: "different" },
  ])("$name", ({ left, right, compared }) => {
    const leftRuleSet = mapOwnerToRuleSet({ owner: left });
    assert(leftRuleSet !== undefined);
    const rightRuleSet = mapOwnerToRuleSet({ owner: right });
    assert(rightRuleSet !== undefined);

    const comparison = compareRuleSets({ left: leftRuleSet, right: rightRuleSet });

    expect(comparison).toBe(compared);
  });
});
