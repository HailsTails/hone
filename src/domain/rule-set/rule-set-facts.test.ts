import { assert, describe, expect, it } from "vitest";

import type { ClauseAddressParts } from "./clause-address.ts";
import { createRuleSetName } from "./create-rule-set-name.ts";
import { createRuleSetFacts, createTeamRuleSet, mapOwnerToRuleSet } from "./rule-set-facts.ts";

describe("createRuleSetFacts", () => {
  it("gives Hone's own rule set no prefix, the records root, the install root and built-in checks", () => {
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
    });
  });

  it("gives a team's rule set its name as prefix and records folder, its declared location and its pieces", () => {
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
    });
  });
});

describe("createTeamRuleSet", () => {
  it.each<readonly [string, ClauseAddressParts["ruleSet"] | undefined]>([
    ["acme", { name: "acme" }],
    ["hone", undefined],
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
