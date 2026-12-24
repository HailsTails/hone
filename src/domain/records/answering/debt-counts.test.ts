import { assert, describe, expect, it } from "vitest";

import { createCheckEngines, type HeldCheck } from "../../language-layer/rule-content.ts";
import type { Check } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import type { Debt, Deviation, PlacedRecord, StatedDebt } from "../hone-records/hone-record.ts";
import { createMeasurementIndex } from "../measurement/measured-at.ts";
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

const CHECKS: readonly HeldCheck<"recipes">[] = [
  { ...FOR_OF, heldSymptom: { recipes: [] } },
  { ...WHILE, heldSymptom: { recipes: [] } },
];

const ENGINES = createCheckEngines({ catalogues: [{ checks: CHECKS }] });

describe("createDebtCounts", () => {
  it("counts a credited debt by the findings at every check it reaches on its file, in total and per check, once each was measured there", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const otherTs = createRepoPath("src/other.ts");
    assert(otherTs.outcome === "ok");
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order.value,
      holding: { held: "stated" },
    };
    const credited: PlacedRecord = { place: { file: ledger.value, index: 0 }, record: debt };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            generatedReaders: [],
            measured: [
              { check: "loop-keyword#for-of", file: order.value },
              { check: "loop-keyword#while", file: order.value },
            ],
          },
        ],
        tracked: [order.value],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });
    const counts = createFindingCounts({
      findings: [
        { check: "loop-keyword#for-of", file: order.value },
        { check: "loop-keyword#while", file: order.value },
        { check: "loop-keyword#while", file: otherTs.value },
      ],
    });

    const debtCounts = createDebtCounts({
      credited: [credited],
      checks: CHECKS,
      measurements,
      counts,
    });

    expect(debtCounts).toEqual([
      {
        place: credited.place,
        debt,
        answered: 2,
        checks: [
          { check: "loop-keyword#for-of", answered: 1 },
          { check: "loop-keyword#while", answered: 1 },
        ],
      },
    ]);
  });

  it("counts only the debt among credited records, leaving a deviation beside it out", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const deviation: Deviation = {
      kind: "deviation",
      recipe: LOOP_KEYWORD,
      file: order.value,
      reasonFails: "a",
      evidence: "b",
      ruleHolds: "c",
    };
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "one-check", check: FOR_OF },
      file: order.value,
      holding: { held: "stated" },
    };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of"],
            generatedReaders: [],
            measured: [{ check: "loop-keyword#for-of", file: order.value }],
          },
        ],
        tracked: [order.value],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [
        { place: { file: ledger.value, index: 0 }, record: deviation },
        { place: { file: ledger.value, index: 1 }, record: debt },
      ],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({
        findings: [{ check: "loop-keyword#for-of", file: order.value }],
      }),
    });

    expect(debtCounts).toEqual([
      {
        place: { file: ledger.value, index: 1 },
        debt,
        answered: 1,
        checks: [{ check: "loop-keyword#for-of", answered: 1 }],
      },
    ]);
  });

  it("counts no carried debt with a reached check left unmeasured at its file", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const debt: Debt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order.value,
      holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
    };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            generatedReaders: [],
            measured: [{ check: "loop-keyword#for-of", file: order.value }],
          },
        ],
        tracked: [order.value],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [{ place: { file: ledger.value, index: 0 }, record: debt }],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({
        findings: [{ check: "loop-keyword#for-of", file: order.value }],
      }),
    });

    expect(debtCounts).toEqual([]);
  });

  it("counts the findings answered by established carried debt when its check measured the file", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const carried: PlacedRecord = {
      place: { file: ledger.value, index: 0 },
      record: {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "one-check", check: FOR_OF },
        file: order.value,
        holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
      },
    };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of"],
            generatedReaders: [],
            measured: [{ check: "loop-keyword#for-of", file: order.value }],
          },
        ],
        tracked: [order.value],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [carried],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({
        findings: [{ check: "loop-keyword#for-of", file: order.value }],
      }),
    });

    expect(debtCounts).toEqual([
      {
        place: carried.place,
        debt: carried.record,
        answered: 1,
        checks: [{ check: "loop-keyword#for-of", answered: 1 }],
      },
    ]);
  });

  it("reports a measured over-count when carried standing is unjudged", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const carried: PlacedRecord = {
      place: { file: ledger.value, index: 0 },
      record: {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "one-check", check: FOR_OF },
        file: order.value,
        findings: 3,
        holding: {
          held: "carried",
          entry: {},
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };
    const measurements = createMeasurementIndex({
      engines: ENGINES,
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of"],
            generatedReaders: [],
            measured: [{ check: "loop-keyword#for-of", file: order.value }],
          },
        ],
        tracked: [order.value],
        nestedRepositories: [],
        generated: [],
        excluded: [],
        fixtures: [],
      },
    });

    const counts = createFindingCounts({
      findings: [{ check: "loop-keyword#for-of", file: order.value }],
    });

    const overCounted = mapDebtCountsToOverCounted({
      counts: createDebtCounts({
        credited: [carried],
        checks: CHECKS,
        measurements,
        counts,
      }),
    });

    expect(overCounted).toEqual([
      {
        place: carried.place,
        debt: carried.record,
        answered: 1,
        recorded: 3,
        reason: "over-counted",
      },
    ]);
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
      {
        place: { file: ledger.value, index: 0 },
        debt: { ...debt, findings: 3 },
        answered: 1,
        checks: [{ check: "loop-keyword#for-of", answered: 1 }],
      },
      {
        place: { file: ledger.value, index: 1 },
        debt: { ...debt, findings: 1 },
        answered: 1,
        checks: [{ check: "loop-keyword#for-of", answered: 1 }],
      },
      {
        place: { file: ledger.value, index: 2 },
        debt: { ...debt, findings: 1 },
        answered: 2,
        checks: [{ check: "loop-keyword#for-of", answered: 2 }],
      },
      {
        place: { file: ledger.value, index: 3 },
        debt,
        answered: 0,
        checks: [{ check: "loop-keyword#for-of", answered: 0 }],
      },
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
