import { assert, describe, expect, it } from "vitest";

import type { Check, SymptomCatalogue } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import type { PlacedRecord, StatedDebt } from "../hone-records/hone-record.ts";
import { measurementIndexOf } from "../measurement/measured-at.ts";
import { createDebtCounts, type DebtCount, mapDebtCountsToOverCounted } from "./debt-counts.ts";
import { createFindingCounts } from "./finding-counts.ts";

const ORDER = "src/order.ts";

const LEDGER = "hone-records/debt/loop-keyword.json";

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
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const otherFile = createRepoPath("src/other.ts");
    assert(otherFile.outcome === "ok");

    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order.value,
      holding: { held: "stated" },
    };
    const credited: PlacedRecord = { place: { file: ledger.value, index: 0 }, record: debt };
    const measurements = measurementIndexOf({
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            measured: [
              { check: "loop-keyword#for-of", file: order.value },
              { check: "loop-keyword#while", file: order.value },
            ],
          },
        ],
        tracked: [order.value],
        excluded: [],
      },
    });
    const counts = createFindingCounts({
      findings: [
        { check: "loop-keyword#for-of", file: order.value },
        { check: "loop-keyword#while", file: order.value },
        { check: "loop-keyword#while", file: otherFile.value },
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
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");

    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order.value,
      findings: 4,
      holding: { held: "stated" },
    };
    const measurements = measurementIndexOf({
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            measured: [{ check: "loop-keyword#for-of", file: order.value }],
          },
        ],
        tracked: [order.value],
        excluded: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [{ place: { file: ledger.value, index: 0 }, record: debt }],
      catalogue: CATALOGUE,
      content: CONTENT,
      measurements,
      counts: createFindingCounts({ findings: [] }),
    });

    expect(debtCounts).toEqual({ outcome: "ok", value: [] });
  });

  it("counts no debt carried from version 1, though every check it reaches was measured", () => {
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");

    const carried: PlacedRecord = {
      place: { file: ledger.value, index: 0 },
      record: {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "one-check", check: FOR_OF },
        file: order.value,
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
            measured: [{ check: "loop-keyword#for-of", file: order.value }],
          },
        ],
        tracked: [order.value],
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
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");

    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "one-check", check: FOR_OF },
      file: order.value,
      holding: { held: "stated" },
    };
    const counts: readonly DebtCount[] = [
      { place: { file: ledger.value, index: 0 }, debt: { ...debt, findings: 3 }, answered: 1 },
      { place: { file: ledger.value, index: 1 }, debt: { ...debt, findings: 1 }, answered: 1 },
      { place: { file: ledger.value, index: 2 }, debt: { ...debt, findings: 1 }, answered: 2 },
      { place: { file: ledger.value, index: 3 }, debt, answered: 0 },
    ];

    const overCounted = mapDebtCountsToOverCounted({ counts });

    expect(overCounted).toEqual([
      {
        reason: "over-counted",
        place: { file: ledger.value, index: 0 },
        debt: { ...debt, findings: 3 },
        recorded: 3,
        answered: 1,
      },
    ]);
  });
});
