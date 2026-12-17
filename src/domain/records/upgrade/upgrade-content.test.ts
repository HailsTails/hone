import { assert, describe, expect, it } from "vitest";

import type { Check, Symptom, SymptomCatalogue } from "../../language-layer/symptom-catalogue.ts";
import {
  createClauseIndex,
  createMemberClauseIndex,
  TOOL_RULE_SET,
} from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { createUpgradeContent } from "./upgrade-content.ts";
import type { UpgradeCatalogue } from "./version-one-clauses.ts";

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

describe("createUpgradeContent", () => {
  it("holds the catalogues, each clause's checks, and the checks paired with the symptoms they name", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const catalogues: readonly UpgradeCatalogue[] = [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: CATALOGUE,
        versionOneClauses: createMemberClauseIndex({
          members: [
            {
              clause: loops.value,
              sight: { kind: "one-symptom", symptom: LOOPS.symptom },
              checks: [LOOPS],
            },
          ],
        }),
      },
    ];
    const heldLoops = { ...LOOPS, heldSymptom: LOOP_KEYWORD };
    const clauseChecks = createClauseIndex({ entries: [[loops.value, [LOOPS]]] });
    const heldClauseChecks = createClauseIndex({ entries: [[loops.value, [heldLoops]]] });

    const upgradeContent = createUpgradeContent({ catalogues });

    expect(upgradeContent).toEqual({
      catalogues,
      clauseChecks,
      held: { outcome: "ok", value: { checks: [heldLoops], clauseChecks: heldClauseChecks } },
    });
  });

  it("holds each clause's checks and fails the held checks naming a symptom no catalogue holds", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const catalogues: readonly UpgradeCatalogue[] = [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: { ...CATALOGUE, symptoms: [] },
        versionOneClauses: createMemberClauseIndex({
          members: [
            {
              clause: loops.value,
              sight: { kind: "one-symptom", symptom: LOOPS.symptom },
              checks: [LOOPS],
            },
          ],
        }),
      },
    ];
    const clauseChecks = createClauseIndex({ entries: [[loops.value, [LOOPS]]] });

    const upgradeContent = createUpgradeContent({ catalogues });

    expect(upgradeContent).toEqual({
      catalogues,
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
    const catalogues: readonly UpgradeCatalogue[] = [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: { ...CATALOGUE, checks: [] },
        versionOneClauses: createMemberClauseIndex({
          members: [
            {
              clause: loops.value,
              sight: { kind: "one-symptom", symptom: LOOPS.symptom },
              checks: [LOOPS],
            },
          ],
        }),
      },
    ];
    const clauseChecks = createClauseIndex({ entries: [[loops.value, []]] });

    const upgradeContent = createUpgradeContent({ catalogues });

    expect(upgradeContent).toEqual({
      catalogues,
      clauseChecks,
      held: { outcome: "ok", value: { checks: [], clauseChecks } },
    });
  });
});
