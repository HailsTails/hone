import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import {
  type ListedAddress,
  listedAddressOf,
  listedAddressText,
  mapListedAddressToCheckAddress,
  sameListedAddress,
} from "./listed-address.ts";

describe("listedAddressText", () => {
  it("writes loop-keyword#loops", () => {
    const address: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops" };

    const text = listedAddressText({ address });

    expect(text).toBe("loop-keyword#loops");
  });

  it("writes team/no-tmp-file#tmp-paths", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const address: ListedAddress = {
      ruleSet: { name: team.value },
      check: "no-tmp-file#tmp-paths",
    };

    const text = listedAddressText({ address });

    expect(text).toBe("team/no-tmp-file#tmp-paths");
  });
});

describe("listedAddressOf", () => {
  it("keeps a rule-set prefix separate from the named check", () => {
    const address = listedAddressOf({ text: "team/no-tmp-file#tmp-paths" });

    expect(address).toEqual({
      ruleSet: { name: "team" },
      check: "no-tmp-file#tmp-paths",
    });
  });

  it("refuses an address whose check name is malformed", () => {
    const address = listedAddressOf({ text: "team/no-tmp-file#tmp--paths" });

    expect(address).toBeUndefined();
  });
});

describe("listedAddressOf for Hone's own check", () => {
  it("reads an unprefixed address as Hone's own", () => {
    const address = listedAddressOf({ text: "loop-keyword#loops" });

    expect(address).toEqual({
      ruleSet: TOOL_RULE_SET,
      check: "loop-keyword#loops",
    });
  });

  it("refuses an address with more than one rule-set separator", () => {
    const address = listedAddressOf({ text: "team/extra/no-tmp-file#tmp-paths" });

    expect(address).toBeUndefined();
  });
});

describe("sameListedAddress", () => {
  it("holds one check in Hone's rule set and a team's different", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");

    const sameness = sameListedAddress({
      left: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops" },
      right: { ruleSet: { name: team.value }, check: "loop-keyword#loops" },
    });

    expect(sameness).toBe("different");
  });

  it("holds one check of one rule set the same", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");

    const sameness = sameListedAddress({
      left: { ruleSet: { name: team.value }, check: "loop-keyword#loops" },
      right: { ruleSet: { name: team.value }, check: "loop-keyword#loops" },
    });

    expect(sameness).toBe("same");
  });
});

describe("mapListedAddressToCheckAddress", () => {
  it("names Hone's check by its symptom and its own name", () => {
    const address: ListedAddress = { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops" };

    const check = mapListedAddressToCheckAddress({ address });

    expect(check).toStrictEqual({
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
    });
  });

  it("names a team's check under the team's rule set", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const address: ListedAddress = {
      ruleSet: { name: team.value },
      check: "no-tmp-file#tmp-paths",
    };

    const check = mapListedAddressToCheckAddress({ address });

    expect(check).toStrictEqual({
      name: "tmp-paths",
      symptom: { ruleSet: { name: "team" }, name: "no-tmp-file" },
    });
  });
});
