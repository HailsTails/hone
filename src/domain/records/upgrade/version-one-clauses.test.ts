import { assert, describe, expect, it } from "vitest";

import type { Check, Symptom, SymptomCatalogue } from "../../language-layer/symptom-catalogue.ts";
import {
  createClauseIndex,
  createMemberClauseIndex,
  TOOL_RULE_SET,
} from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import type { Remedy } from "../../runner/runner-result-types.ts";
import {
  createVersionOneContent,
  listToolCheckAddresses,
  mapFindingToSymptomReading,
  type SymptomReading,
  type ToolUpgradeCatalogue,
  type UpgradeCatalogue,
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
      remedy: { form: "branching-with-if" },
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" } },
    },
    {
      name: "names another form's symptom for another section of the same clause",
      address: "CD-27#test-body-logic",
      remedy: { form: "a-let" },
      reading: { reading: "named", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
    },
    {
      name: "names the symptom of the unresolved-reference form for a finding that carries an unresolved reference",
      address: "CD-27#test-body-logic",
      remedy: {
        unresolved: { kind: "reference-missing", reference: "./tsconfig.app.json" },
      } as const,
      reading: {
        reading: "named",
        symptom: { ruleSet: TOOL_RULE_SET, name: "strictness-weakened" },
      },
    },
    {
      name: "is not in the catalogue for a by-form clause's form the clause does not list",
      address: "CD-27#test-body-logic",
      remedy: { form: "a-new-form" },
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
            {
              form: "unresolved-reference",
              symptom: { ruleSet: TOOL_RULE_SET, name: "strictness-weakened" },
            },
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

const LOOP_KEYWORD: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const LOOPS: Check = {
  name: "loops",
  symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
  page: "loop-keyword/loops.md",
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
};

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [LOOP_KEYWORD],
  reviewOnlyChecks: [],
  checks: [LOOPS],
  namedBans: [],
};

describe("createVersionOneContent", () => {
  it("holds Hone's catalogue, its clauses, each clause's checks, and the checks paired with the symptoms they name", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const loopsClause: VersionOneClause = {
      clause: loops.value,
      sight: { kind: "one-symptom", symptom: LOOPS.symptom },
      checks: [LOOPS],
    };
    const tool: ToolUpgradeCatalogue = {
      catalogue: CATALOGUE,
      versionOneClauses: createMemberClauseIndex({ members: [loopsClause] }),
    };
    const heldLoops = { ...LOOPS, heldSymptom: LOOP_KEYWORD };
    const clauseChecks = createClauseIndex({ entries: [[loops.value, [LOOPS]]] });
    const heldClauseChecks = createClauseIndex({ entries: [[loops.value, [heldLoops]]] });

    const versionOne = createVersionOneContent({ tool, teams: [] });

    expect(versionOne).toEqual({
      toolCatalogue: CATALOGUE,
      clauses: createMemberClauseIndex({ members: [loopsClause] }),
      clauseChecks,
      held: { outcome: "ok", value: { checks: [heldLoops], clauseChecks: heldClauseChecks } },
    });
  });

  it("holds each clause's checks and fails the held checks naming a symptom no catalogue holds", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const loopsClause: VersionOneClause = {
      clause: loops.value,
      sight: { kind: "one-symptom", symptom: LOOPS.symptom },
      checks: [LOOPS],
    };
    const tool: ToolUpgradeCatalogue = {
      catalogue: { ...CATALOGUE, symptoms: [] },
      versionOneClauses: createMemberClauseIndex({ members: [loopsClause] }),
    };
    const clauseChecks = createClauseIndex({ entries: [[loops.value, [LOOPS]]] });

    const versionOne = createVersionOneContent({ tool, teams: [] });

    expect(versionOne).toEqual({
      toolCatalogue: { ...CATALOGUE, symptoms: [] },
      clauses: createMemberClauseIndex({ members: [loopsClause] }),
      clauseChecks,
      held: {
        outcome: "failed",
        error: {
          kind: "symptom-unheld",
          symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
        },
      },
    });
  });

  it("holds no check under a clause that names a check no catalogue holds", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const loopsClause: VersionOneClause = {
      clause: loops.value,
      sight: { kind: "one-symptom", symptom: LOOPS.symptom },
      checks: [LOOPS],
    };
    const tool: ToolUpgradeCatalogue = {
      catalogue: { ...CATALOGUE, checks: [] },
      versionOneClauses: createMemberClauseIndex({ members: [loopsClause] }),
    };
    const clauseChecks = createClauseIndex({ entries: [[loops.value, []]] });

    const versionOne = createVersionOneContent({ tool, teams: [] });

    expect(versionOne).toEqual({
      toolCatalogue: { ...CATALOGUE, checks: [] },
      clauses: createMemberClauseIndex({ members: [loopsClause] }),
      clauseChecks,
      held: { outcome: "ok", value: { checks: [], clauseChecks } },
    });
  });

  it("holds under each clause of Hone's and a team's catalogues the checks that catalogue holds", () => {
    const loops = createClauseAddress("CD-15#loops");
    const teamLoops = createClauseAddress("team/CD-15#loops");
    assert(loops.outcome === "ok");
    assert(teamLoops.outcome === "ok");
    const teamLoopKeyword: Symptom = { ...LOOP_KEYWORD, ruleSet: teamLoops.value.ruleSet };
    const teamLoopsCheck: Check = {
      ...LOOPS,
      symptom: { ruleSet: teamLoops.value.ruleSet, name: "loop-keyword" },
    };
    const loopsClause: VersionOneClause = {
      clause: loops.value,
      sight: { kind: "sees-no-symptom" },
      checks: [LOOPS],
    };
    const teamLoopsClause: VersionOneClause = {
      clause: teamLoops.value,
      sight: { kind: "sees-no-symptom" },
      checks: [teamLoopsCheck],
    };
    const tool: ToolUpgradeCatalogue = {
      catalogue: CATALOGUE,
      versionOneClauses: createMemberClauseIndex({
        members: [loopsClause],
      }),
    };
    const team: UpgradeCatalogue = {
      ruleSet: teamLoops.value.ruleSet,
      catalogue: { ...CATALOGUE, symptoms: [teamLoopKeyword], checks: [teamLoopsCheck] },
      versionOneClauses: createMemberClauseIndex({
        members: [teamLoopsClause],
      }),
    };
    const heldLoops = { ...LOOPS, heldSymptom: LOOP_KEYWORD };
    const heldTeamLoops = { ...teamLoopsCheck, heldSymptom: teamLoopKeyword };
    const clauseChecks = createClauseIndex({
      entries: [
        [loops.value, [LOOPS]],
        [teamLoops.value, [teamLoopsCheck]],
      ],
    });
    const heldClauseChecks = createClauseIndex({
      entries: [
        [loops.value, [heldLoops]],
        [teamLoops.value, [heldTeamLoops]],
      ],
    });

    const versionOne = createVersionOneContent({ tool, teams: [team] });

    expect(versionOne).toEqual({
      toolCatalogue: CATALOGUE,
      clauses: createMemberClauseIndex({ members: [loopsClause, teamLoopsClause] }),
      clauseChecks,
      held: {
        outcome: "ok",
        value: { checks: [heldLoops, heldTeamLoops], clauseChecks: heldClauseChecks },
      },
    });
  });
});

describe("listToolCheckAddresses", () => {
  it("lists the address of every check Hone's catalogue holds, in its order", () => {
    const addresses = listToolCheckAddresses({
      tool: { catalogue: { ...CATALOGUE, checks: [LOOPS, { ...LOOPS, name: "test-body" }] } },
    });

    expect(addresses).toEqual(["loop-keyword#loops", "loop-keyword#test-body"]);
  });
});
