import { assert, describe, expect, it, vi } from "vitest";

import type { RuleContent } from "../../language-layer/rule-content.ts";
import type { Check, Symptom } from "../../language-layer/symptom-catalogue.ts";
import {
  createClauseIndex,
  createMemberClauseIndex,
  readClauseEntry,
  TOOL_RULE_SET,
} from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import {
  createClauseChecks,
  mapAddressToNamedCheck,
  mapClauseToChecks,
  type NamedCheck,
} from "./clause-checks.ts";

describe("createClauseChecks", () => {
  it("holds under each clause the checks of version 1's names the content holds", () => {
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
    const check = vi
      .fn<RuleContent<keyof Symptom, Check>["check"]>()
      .mockReturnValueOnce({ outcome: "ok", value: loopKeywordLoops })
      .mockReturnValueOnce({ outcome: "ok", value: rebindingTestBody });

    const clauseChecks = createClauseChecks({
      versionOneClauses: [
        createMemberClauseIndex({
          members: [
            {
              clause: loops.value,
              sight: { kind: "sees-no-symptom" },
              checks: [
                { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
              ],
            },
          ],
        }),
        createMemberClauseIndex({
          members: [
            {
              clause: testBodyLogic.value,
              sight: { kind: "sees-no-symptom" },
              checks: [
                { name: "test-body", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
              ],
            },
          ],
        }),
      ],
      content: { check },
    });

    const loopsChecks = readClauseEntry({ index: clauseChecks, clause: loops.value });
    const testBodyLogicChecks = readClauseEntry({
      index: clauseChecks,
      clause: testBodyLogic.value,
    });

    expect(loopsChecks).toEqual([loopKeywordLoops]);
    expect(testBodyLogicChecks).toEqual([rebindingTestBody]);
  });

  it("asks the content for each check a clause names", () => {
    const loops = createClauseAddress("team/CD-15#loops");
    assert(loops.outcome === "ok");
    const teamLoops = {
      name: "loops",
      symptom: { ruleSet: loops.value.ruleSet, name: "loop-keyword" },
    };
    const check = vi
      .fn<RuleContent<keyof Symptom, Check>["check"]>()
      .mockReturnValue({ outcome: "failed", error: { kind: "check-unheld", check: teamLoops } });

    createClauseChecks({
      versionOneClauses: [
        createMemberClauseIndex({
          members: [
            { clause: loops.value, sight: { kind: "sees-no-symptom" }, checks: [teamLoops] },
          ],
        }),
      ],
      content: { check },
    });

    expect(check).toHaveBeenCalledExactlyOnceWith(teamLoops);
  });

  it("holds no check a clause names when the content does not hold it", () => {
    const loops = createClauseAddress("team/CD-15#loops");
    assert(loops.outcome === "ok");
    const teamLoops = {
      name: "loops",
      symptom: { ruleSet: loops.value.ruleSet, name: "loop-keyword" },
    };
    const check = vi
      .fn<RuleContent<keyof Symptom, Check>["check"]>()
      .mockReturnValue({ outcome: "failed", error: { kind: "check-unheld", check: teamLoops } });

    const clauseChecks = createClauseChecks({
      versionOneClauses: [
        createMemberClauseIndex({
          members: [
            { clause: loops.value, sight: { kind: "sees-no-symptom" }, checks: [teamLoops] },
          ],
        }),
      ],
      content: { check },
    });

    const loopsChecks = readClauseEntry({ index: clauseChecks, clause: loops.value });

    expect(loopsChecks).toEqual([]);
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
    const clauseChecks = createClauseIndex({ entries: [[loops.value, [loopKeywordLoops]]] });

    const checks = mapClauseToChecks({
      clauseChecks,
      clause: loops.value,
    });

    expect(checks).toEqual([loopKeywordLoops]);
  });

  it("reads no check for a clause nothing is held under", () => {
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const clauseChecks = createClauseIndex<readonly Check[]>({ entries: [] });

    const checks = mapClauseToChecks({ clauseChecks, clause: layering.value });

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
    const clauseChecks = createClauseIndex({
      entries: [[testBodyLogic.value, [rebindingTestBody]]],
    });

    const found = mapAddressToNamedCheck({
      clauseChecks,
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
    const clauseChecks = createClauseIndex<readonly Check[]>({
      entries: [[testBodyLogic.value, []]],
    });

    const found = mapAddressToNamedCheck({
      clauseChecks,
      clause: testBodyLogic.value,
      address,
    });

    expect(found).toEqual(named);
  });
});
