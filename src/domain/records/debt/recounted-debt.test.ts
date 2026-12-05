import { describe, expect, it } from "vitest";

import type { StaleEntry } from "../../report/run-report.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { DebtCount } from "../answering/debt-counts.ts";
import type { StatedDebt } from "../hone-records/hone-record.ts";
import { createRecountedDebt } from "./recounted-debt.ts";

const ORDER = repoPathOf("src/order.ts");

const LEDGER = repoPathOf("hone-records/debt/loop-keyword.json");

const UNCOUNTED_DEBT: StatedDebt = {
  kind: "debt",
  file: ORDER,
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  reach: {
    reaches: "one-check",
    check: { name: "loop-statement", symptom: { ruleSet: "hone", name: "loop-keyword" } },
  },
  holding: { held: "stated" },
};

const UNTOUCHED: TouchedSet = { measured: "yes", paths: new Set() };

describe("createRecountedDebt", () => {
  it("lowers each count the run reports as over-counted to what it answers, on a file the change touched", () => {
    const debt: StatedDebt = { ...UNCOUNTED_DEBT, findings: 3 };
    const stale: readonly StaleEntry[] = [
      {
        kind: "record",
        record: {
          reason: "over-counted",
          place: { file: LEDGER, index: 0 },
          debt,
          recorded: 3,
          answered: 1,
        },
      },
    ];
    const touched: TouchedSet = { measured: "yes", paths: new Set([ORDER]) };

    const recounted = createRecountedDebt({ report: { stale, debtCounts: [] }, touched });

    expect(recounted).toEqual([{ place: { file: LEDGER, index: 0 }, debt, findings: 1 }]);
  });

  it.each<[string, TouchedSet]>([
    ["unmeasured", { measured: "no", base: { state: "not-given" } }],
    ["left to another run", { measured: "elsewhere" }],
  ])("lowers an over-counted record when the touched set is %s", (_case, touched) => {
    const debt: StatedDebt = { ...UNCOUNTED_DEBT, findings: 2 };
    const stale: readonly StaleEntry[] = [
      {
        kind: "record",
        record: {
          reason: "over-counted",
          place: { file: LEDGER, index: 1 },
          debt,
          recorded: 2,
          answered: 0,
        },
      },
    ];

    const recounted = createRecountedDebt({ report: { stale, debtCounts: [] }, touched });

    expect(recounted).toEqual([{ place: { file: LEDGER, index: 1 }, debt, findings: 0 }]);
  });

  it("lowers nothing for a stale record that answers nothing, which pruning removes instead", () => {
    const stale: readonly StaleEntry[] = [
      {
        kind: "record",
        record: {
          reason: "credited-nothing",
          placed: { place: { file: LEDGER, index: 0 }, record: { ...UNCOUNTED_DEBT, findings: 2 } },
        },
      },
    ];

    const recounted = createRecountedDebt({
      report: { stale, debtCounts: [] },
      touched: UNTOUCHED,
    });

    expect(recounted).toEqual([]);
  });

  it("lowers nothing for a stale exclude entry, which is no record", () => {
    const stale: readonly StaleEntry[] = [{ kind: "exclude", exclude: repoPathOf("dist") }];

    const recounted = createRecountedDebt({
      report: { stale, debtCounts: [] },
      touched: UNTOUCHED,
    });

    expect(recounted).toEqual([]);
  });

  it("leaves a counted record the run judged and found no slack in", () => {
    const debtCounts: readonly DebtCount[] = [
      { place: { file: LEDGER, index: 0 }, debt: { ...UNCOUNTED_DEBT, findings: 1 }, answered: 1 },
    ];

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched: UNTOUCHED,
    });

    expect(recounted).toEqual([]);
  });

  it("writes a missing count on a file the change left alone, the findings the run judged it answers", () => {
    const debtCounts: readonly DebtCount[] = [
      { place: { file: LEDGER, index: 2 }, debt: UNCOUNTED_DEBT, answered: 2 },
    ];

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched: UNTOUCHED,
    });

    expect(recounted).toEqual([
      { place: { file: LEDGER, index: 2 }, debt: UNCOUNTED_DEBT, findings: 2 },
    ]);
  });

  it.each<[string, TouchedSet]>([
    ["touched by the change", { measured: "yes", paths: new Set([ORDER]) }],
    ["unmeasured", { measured: "no", base: { state: "not-given" } }],
    ["left to another run", { measured: "elsewhere" }],
    ["left to a later change", { measured: "later-change" }],
  ])("writes no missing count on a file %s", (_case, touched) => {
    const debtCounts: readonly DebtCount[] = [
      { place: { file: LEDGER, index: 0 }, debt: UNCOUNTED_DEBT, answered: 1 },
    ];

    const recounted = createRecountedDebt({ report: { stale: [], debtCounts }, touched });

    expect(recounted).toEqual([]);
  });
});
