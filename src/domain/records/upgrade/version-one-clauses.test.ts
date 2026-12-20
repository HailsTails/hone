import { assert, describe, expect, it } from "vitest";

import { createMemberClauseIndex, TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import type { Remedy } from "../../runner/runner-result-types.ts";
import {
  mapFindingToSymptomReading,
  type SymptomReading,
  type VersionOneClause,
} from "./version-one-clauses.ts";

describe("mapFindingToSymptomReading", () => {
  it.each<{
    readonly name: string;
    readonly address:
      | "CD-44#parameter-reassignment"
      | "CD-27#test-body-logic"
      | "CD-9#result-failures"
      | "CD-17#clock-sources"
      | "team/CD-44#parameter-reassignment";
    readonly remedy: Remedy | undefined;
    readonly reading: SymptomReading;
  }>([
    {
      name: "names the one symptom a clause sees",
      address: "CD-44#parameter-reassignment",
      remedy: undefined,
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
    {
      name: "names the symptom of the form a by-form clause's finding gives as its form",
      address: "CD-27#test-body-logic",
      remedy: { fix: "write it out", form: "branching-with-if" },
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" } },
    },
    {
      name: "names another form's symptom for another section of the same clause",
      address: "CD-27#test-body-logic",
      remedy: { fix: "write it out", form: "a-let" },
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
    {
      name: "is not in the catalogue for a by-form clause's form the clause does not list",
      address: "CD-27#test-body-logic",
      remedy: { fix: "write it out", form: "a-new-form" },
      reading: { reading: "not-in-catalogue" },
    },
    {
      name: "is not in the catalogue for a by-form clause's finding with no form",
      address: "CD-27#test-body-logic",
      remedy: undefined,
      reading: { reading: "not-in-catalogue" },
    },
    {
      name: "sees no symptom for a clause that sees none",
      address: "CD-9#result-failures",
      remedy: undefined,
      reading: { reading: "sees-no-symptom" },
    },
    {
      name: "is not in the catalogue for a clause version 1 does not list",
      address: "CD-17#clock-sources",
      remedy: undefined,
      reading: { reading: "not-in-catalogue" },
    },
    {
      name: "is not in the catalogue for the same clause in a team's rule set",
      address: "team/CD-44#parameter-reassignment",
      remedy: undefined,
      reading: { reading: "not-in-catalogue" },
    },
  ])("$name", ({ address, remedy, reading }) => {
    const parameterReassignment = createClauseAddress("CD-44#parameter-reassignment");
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    const resultFailures = createClauseAddress("CD-9#result-failures");
    const found = createClauseAddress(address);
    assert(parameterReassignment.outcome === "ok");
    assert(testBodyLogic.outcome === "ok");
    assert(resultFailures.outcome === "ok");
    assert(found.outcome === "ok");
    const versionOneClauses: readonly VersionOneClause[] = [
      {
        clause: parameterReassignment.value,
        sight: {
          kind: "one-symptom",
          symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
        },
        checks: [],
      },
      {
        clause: testBodyLogic.value,
        sight: {
          kind: "symptom-by-form",
          forms: [
            {
              form: "branching-with-if",
              symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
            },
            { form: "a-let", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
          ],
        },
        checks: [],
      },
      { clause: resultFailures.value, sight: { kind: "sees-no-symptom" }, checks: [] },
    ];

    const symptomReading = mapFindingToSymptomReading({
      clauses: createMemberClauseIndex({ members: versionOneClauses }),
      finding: { clause: found.value, remedy },
    });

    expect(symptomReading).toEqual(reading);
  });
});
