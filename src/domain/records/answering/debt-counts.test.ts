import { describe, expect, it } from "vitest";

import type { Check, SymptomCatalogue } from "../../language-layer/symptom-catalogue.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import type { PlacedRecord, StatedDebt } from "../hone-records/hone-record.ts";
import { measurementIndexOf } from "../measurement/measured-at.ts";
import { createDebtCounts, type DebtCount, mapDebtCountsToOverCounted } from "./debt-counts.ts";
import { createFindingCounts } from "./finding-counts.ts";

const ORDER = repoPathOf("src/order.ts");

const LEDGER = repoPathOf("hone-records/debt/loop-keyword.json");

const LOOP_KEYWORD = { ruleSet: TOOL_RULE_SET, name: "loop-keyword" };

const FOR_OF: Check = {
  name: "for-of",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/for-of.md",
  forms: [],
  findingSpecifics: [],
  engines: [{ name: "walker" }],
};

const WHILE: Check = { ...FOR_OF, name: "while", page: "loop-keyword/while.md" };

const CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  clauses: [],
  namedBans: [],
  checks: [FOR_OF, WHILE],
};

const CONTENT = { symptoms: new Map([["loop-keyword", { recipes: [] }]]) };

describe("createDebtCounts", () => {
  it("counts a credited debt by the findings at every check it reaches on its file, once each was measured there", () => {
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: ORDER,
      holding: { held: "stated" },
    };
    const credited: PlacedRecord = { place: { file: LEDGER, index: 0 }, record: debt };
    const measurements = measurementIndexOf({
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            measured: [
              { check: "loop-keyword#for-of", file: ORDER },
              { check: "loop-keyword#while", file: ORDER },
            ],
          },
        ],
        tracked: [ORDER],
        excluded: [],
      },
    });
    const counts = createFindingCounts({
      findings: [
        { check: "loop-keyword#for-of", file: ORDER },
        { check: "loop-keyword#while", file: ORDER },
        { check: "loop-keyword#while", file: repoPathOf("src/other.ts") },
      ],
    });

    const debtCounts = createDebtCounts({
      credited: [credited],
      catalogue: CATALOGUE,
      content: CONTENT,
      measurements,
      counts,
    });

    expect(debtCounts).toEqual({
      outcome: "ok",
      value: [{ place: credited.place, debt, answered: 2 }],
    });
  });

  it("counts no debt with a reached check left unmeasured at its file", () => {
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: ORDER,
      findings: 4,
      holding: { held: "stated" },
    };
    const measurements = measurementIndexOf({
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            measured: [{ check: "loop-keyword#for-of", file: ORDER }],
          },
        ],
        tracked: [ORDER],
        excluded: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [{ place: { file: LEDGER, index: 0 }, record: debt }],
      catalogue: CATALOGUE,
      content: CONTENT,
      measurements,
      counts: createFindingCounts({ findings: [] }),
    });

    expect(debtCounts).toEqual({ outcome: "ok", value: [] });
  });

  it("counts no debt carried from version 1, though every check it reaches was measured", () => {
    const carried: PlacedRecord = {
      place: { file: LEDGER, index: 0 },
      record: {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "one-check", check: FOR_OF },
        file: ORDER,
        findings: 4,
        holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
      },
    };
    const measurements = measurementIndexOf({
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of"],
            measured: [{ check: "loop-keyword#for-of", file: ORDER }],
          },
        ],
        tracked: [ORDER],
        excluded: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [carried],
      catalogue: CATALOGUE,
      content: CONTENT,
      measurements,
      counts: createFindingCounts({ findings: [] }),
    });

    expect(debtCounts).toEqual({ outcome: "ok", value: [] });
  });
});

describe("mapDebtCountsToOverCounted", () => {
  it("lists only a counted debt whose count is above what it answers, with both counts", () => {
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "one-check", check: FOR_OF },
      file: ORDER,
      holding: { held: "stated" },
    };
    const counts: readonly DebtCount[] = [
      { place: { file: LEDGER, index: 0 }, debt: { ...debt, findings: 3 }, answered: 1 },
      { place: { file: LEDGER, index: 1 }, debt: { ...debt, findings: 1 }, answered: 1 },
      { place: { file: LEDGER, index: 2 }, debt: { ...debt, findings: 1 }, answered: 2 },
      { place: { file: LEDGER, index: 3 }, debt, answered: 0 },
    ];

    const overCounted = mapDebtCountsToOverCounted({ counts });

    expect(overCounted).toEqual([
      {
        reason: "over-counted",
        place: { file: LEDGER, index: 0 },
        debt: { ...debt, findings: 3 },
        recorded: 3,
        answered: 1,
      },
    ]);
  });
});
