import { assert, describe, expect, it } from "vitest";

import type { HeldCheck } from "../../language-layer/rule-content.ts";
import type { Check } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { Debt, PlacedRecord, StatedDebt } from "../hone-records/hone-record.ts";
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

describe("createDebtCounts", () => {
  it("gives each count the inline exceptions it holds at the checks it reaches on its file, in total and at each check, beside what it answers", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order,
      findings: 1,
      holding: { held: "stated" },
    };
    const credited: PlacedRecord = { place: { file: ledger, index: 0 }, record: debt };
    const measurements = createMeasurementIndex({
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            generatedReaders: [],
            measured: [
              { check: "loop-keyword#for-of", file: order },
              { check: "loop-keyword#while", file: order },
            ],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
      },
    });
    const directive = { check: "loop-keyword#while", file: order } as const;
    const counts = createFindingCounts({
      findings: [{ check: "loop-keyword#for-of", file: order }, directive],
    });
    const held = createFindingCounts({ findings: [directive] });

    const debtCounts = createDebtCounts({
      credited: [credited],
      checks: CHECKS,
      measurements,
      counts,
      held,
    });

    expect(debtCounts).toEqual([
      {
        place: credited.place,
        debt,
        answered: 2,
        inlineExceptions: 1,
        checks: [
          { check: "loop-keyword#for-of", answered: 1, inlineExceptions: 0 },
          { check: "loop-keyword#while", answered: 1, inlineExceptions: 1 },
        ],
      },
    ]);
  });

  it("counts a credited debt by the findings at every check it reaches on its file, in total and per check, once each was measured there", () => {
    const roots = everyOk({
      entries: [ORDER, LEDGER, "src/other.ts"] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [order, ledger, otherTs] = roots.value;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order,
      holding: { held: "stated" },
    };
    const credited: PlacedRecord = { place: { file: ledger, index: 0 }, record: debt };
    const measurements = createMeasurementIndex({
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            generatedReaders: [],
            measured: [
              { check: "loop-keyword#for-of", file: order },
              { check: "loop-keyword#while", file: order },
            ],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
      },
    });
    const counts = createFindingCounts({
      findings: [
        { check: "loop-keyword#for-of", file: order },
        { check: "loop-keyword#while", file: order },
        { check: "loop-keyword#while", file: otherTs },
      ],
    });

    const debtCounts = createDebtCounts({
      credited: [credited],
      checks: CHECKS,
      measurements,
      counts,
      held: new Map(),
    });

    expect(debtCounts).toEqual([
      {
        place: credited.place,
        debt,
        answered: 2,
        inlineExceptions: 0,
        checks: [
          { check: "loop-keyword#for-of", answered: 1, inlineExceptions: 0 },
          { check: "loop-keyword#while", answered: 1, inlineExceptions: 0 },
        ],
      },
    ]);
  });

  it("counts no carried debt with a reached check left unmeasured at its file", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const debt: Debt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "whole-symptom" },
      file: order,
      holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
    };
    const measurements = createMeasurementIndex({
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of", "loop-keyword#while"],
            generatedReaders: [],
            measured: [{ check: "loop-keyword#for-of", file: order }],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [{ place: { file: ledger, index: 0 }, record: debt }],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({ findings: [{ check: "loop-keyword#for-of", file: order }] }),
      held: new Map(),
    });

    expect(debtCounts).toEqual([]);
  });

  it("counts the findings answered by established carried debt when its check measured the file", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const carried: PlacedRecord = {
      place: { file: ledger, index: 0 },
      record: {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "one-check", check: FOR_OF },
        file: order,
        holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
      },
    };
    const measurements = createMeasurementIndex({
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of"],
            generatedReaders: [],
            measured: [{ check: "loop-keyword#for-of", file: order }],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
      },
    });

    const debtCounts = createDebtCounts({
      credited: [carried],
      checks: CHECKS,
      measurements,
      counts: createFindingCounts({ findings: [{ check: "loop-keyword#for-of", file: order }] }),
      held: new Map(),
    });

    expect(debtCounts).toEqual([
      {
        place: carried.place,
        debt: carried.record,
        answered: 1,
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#for-of", answered: 1, inlineExceptions: 0 }],
      },
    ]);
  });

  it("reports a measured over-count when carried standing is unjudged", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const carried: PlacedRecord = {
      place: { file: ledger, index: 0 },
      record: {
        kind: "debt",
        symptom: LOOP_KEYWORD,
        reach: { reaches: "one-check", check: FOR_OF },
        file: order,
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
      measurements: {
        runs: [
          {
            mechanism: "walker",
            selected: ["loop-keyword#for-of"],
            generatedReaders: [],
            measured: [{ check: "loop-keyword#for-of", file: order }],
          },
        ],
        tracked: [order],
        nestedRepositories: [],
        generated: [],
        excluded: [],
      },
    });

    const counts = createFindingCounts({
      findings: [{ check: "loop-keyword#for-of", file: order }],
    });

    const overCounted = mapDebtCountsToOverCounted({
      counts: createDebtCounts({
        credited: [carried],
        checks: CHECKS,
        measurements,
        counts,
        held: new Map(),
      }),
    });

    expect(overCounted).toEqual([
      {
        place: carried.place,
        debt: carried.record,
        answered: 1,
        recorded: 3,
        reason: "over-counted",
        inlineExceptions: 0,
      },
    ]);
  });
});

describe("mapDebtCountsToOverCounted", () => {
  it("lists only a counted debt whose count is above what it answers, with both counts", () => {
    const roots = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(roots.outcome === "ok");
    const [order, ledger] = roots.value;
    const debt: StatedDebt = {
      kind: "debt",
      symptom: LOOP_KEYWORD,
      reach: { reaches: "one-check", check: FOR_OF },
      file: order,
      holding: { held: "stated" },
    };
    const counts: readonly DebtCount[] = [
      {
        place: { file: ledger, index: 0 },
        debt: { ...debt, findings: 3 },
        answered: 1,
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#for-of", answered: 1, inlineExceptions: 0 }],
      },
      {
        place: { file: ledger, index: 1 },
        debt: { ...debt, findings: 1 },
        answered: 1,
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#for-of", answered: 1, inlineExceptions: 0 }],
      },
      {
        place: { file: ledger, index: 2 },
        debt: { ...debt, findings: 1 },
        answered: 2,
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#for-of", answered: 2, inlineExceptions: 0 }],
      },
      {
        place: { file: ledger, index: 3 },
        debt,
        answered: 0,
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#for-of", answered: 0, inlineExceptions: 0 }],
      },
    ];

    const overCounted = mapDebtCountsToOverCounted({ counts });

    expect(overCounted).toEqual([
      {
        reason: "over-counted",
        inlineExceptions: 0,
        place: { file: ledger, index: 0 },
        debt: { ...debt, findings: 3 },
        recorded: 3,
        answered: 1,
      },
    ]);
  });
});
