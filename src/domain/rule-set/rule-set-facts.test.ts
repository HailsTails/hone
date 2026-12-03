import { describe, expect, it } from "vitest";

import type { RuleSetIdentity } from "./clause-address-types.ts";
import {
  createRuleSetFacts,
  createTeamRuleSet,
  mapOwnerToRuleSet,
  type TeamRuleSet,
} from "./rule-set-facts.ts";
import { ruleSetNameOf } from "./rule-set-name-of.ts";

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
    const ruleSet = { name: ruleSetNameOf("acme") };

    const facts = createRuleSetFacts({ ruleSet });

    expect(facts).toEqual({
      ruleSet: { name: ruleSetNameOf("acme") },
      owner: ruleSetNameOf("acme"),
      namePrefix: "acme/",
      recordsSegments: [ruleSetNameOf("acme")],
      filesRoot: "declared-location",
      sharedRecordKinds: "receives",
      checks: "pieces",
    });
  });
});

describe("createTeamRuleSet", () => {
  it.each<readonly [string, TeamRuleSet | undefined]>([
    ["acme", { name: ruleSetNameOf("acme") }],
    ["hone", undefined],
    ["Acme", undefined],
    ["acme/ui", undefined],
  ])("reads %s", (name, expected) => {
    const ruleSet = createTeamRuleSet({ name });

    expect(ruleSet).toEqual(expected);
  });
});

describe("mapOwnerToRuleSet", () => {
  it.each<readonly [string, RuleSetIdentity | undefined]>([
    ["hone", "hone"],
    ["acme", { name: ruleSetNameOf("acme") }],
    ["Acme", undefined],
  ])("reads %s", (owner, expected) => {
    const ruleSet = mapOwnerToRuleSet({ owner });

    expect(ruleSet).toEqual(expected);
  });
});
