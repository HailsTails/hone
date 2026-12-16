import { assert, describe, expect, it } from "vitest";

import type { Check } from "../../language-layer/symptom-catalogue.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import {
  createClauseChecks,
  mapAddressToNamedCheck,
  mapClauseToChecks,
  type NamedCheck,
} from "./clause-checks.ts";

describe("createClauseChecks", () => {
  it("holds under each clause the checks version 1 names for it, found among the checks given", () => {
    const loops = createClauseAddress("CD-15#loops");
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(loops.outcome === "ok");
    assert(testBodyLogic.outcome === "ok");
    const loopKeywordLoops: Check = {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      engines: [{ name: "walker" }],
      forms: [],
      findingSpecifics: [],
    };
    const rebindingTestBody: Check = {
      name: "test-body",
      symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
      page: "rebinding/test-body.md",
      engines: [{ name: "walker" }],
      forms: ["a-let"],
      findingSpecifics: [],
    };

    const clauseChecks = createClauseChecks({
      clauses: [
        {
          clause: loops.value,
          sight: { kind: "sees-no-symptom" },
          checks: [{ name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } }],
        },
        {
          clause: testBodyLogic.value,
          sight: { kind: "sees-no-symptom" },
          checks: [{ name: "test-body", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } }],
        },
      ],
      checks: [loopKeywordLoops, rebindingTestBody],
    });

    expect(clauseChecks).toEqual(
      new Map([
        ["CD-15#loops", [loopKeywordLoops]],
        ["CD-27#test-body-logic", [rebindingTestBody]],
      ]),
    );
  });

  it("holds no check a clause names when no check of that rule set is given", () => {
    const loops = createClauseAddress("team/CD-15#loops");
    assert(loops.outcome === "ok");
    const toolLoops: Check = {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      engines: [{ name: "walker" }],
      forms: [],
      findingSpecifics: [],
    };

    const clauseChecks = createClauseChecks({
      clauses: [
        {
          clause: loops.value,
          sight: { kind: "sees-no-symptom" },
          checks: [
            {
              name: "loops",
              symptom: { ruleSet: loops.value.ruleSet, name: "loop-keyword" },
            },
          ],
        },
      ],
      checks: [toolLoops],
    });

    expect(clauseChecks).toEqual(new Map([["team/CD-15#loops", []]]));
  });
});

describe("mapClauseToChecks", () => {
  it("reads the checks held under a clause's address", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const loopKeywordLoops: Check = {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      engines: [{ name: "walker" }],
      forms: [],
      findingSpecifics: [],
    };

    const checks = mapClauseToChecks({
      clauseChecks: new Map([["CD-15#loops", [loopKeywordLoops]]]),
      clause: loops.value,
    });

    expect(checks).toEqual([loopKeywordLoops]);
  });

  it("reads no check for a clause nothing is held under", () => {
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");

    const checks = mapClauseToChecks({ clauseChecks: new Map(), clause: layering.value });

    expect(checks).toEqual([]);
  });
});

describe("mapAddressToNamedCheck", () => {
  it("is the clause's check it names", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const rebindingTestBody: Check = {
      name: "test-body",
      symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
      page: "rebinding/test-body.md",
      engines: [{ name: "walker" }],
      forms: ["a-let"],
      findingSpecifics: [],
    };

    const found = mapAddressToNamedCheck({
      clauseChecks: new Map([["CD-27#test-body-logic", [rebindingTestBody]]]),
      clause: testBodyLogic.value,
      address: "rebinding#test-body",
    });

    expect(found).toEqual({ named: "check", check: rebindingTestBody });
  });

  it.each<{
    readonly name: string;
    readonly address: string | undefined;
    readonly named: NamedCheck;
  }>([
    { name: "is unnamed when no check is named", address: undefined, named: { named: "unnamed" } },
    {
      name: "is not of the clause for another check",
      address: "loop-keyword#loops",
      named: { named: "not-of-the-clause", address: "loop-keyword#loops" },
    },
    {
      name: "is not of the clause for a name with no hash",
      address: "nohash",
      named: { named: "not-of-the-clause", address: "nohash" },
    },
  ])("$name", ({ address, named }) => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");

    const found = mapAddressToNamedCheck({
      clauseChecks: new Map([["CD-27#test-body-logic", []]]),
      clause: testBodyLogic.value,
      address,
    });

    expect(found).toEqual(named);
  });
});
