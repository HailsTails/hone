import { assert, describe, expect, it } from "vitest";

import type { StaleEntry } from "../../report/run-report.ts";
import { createCommit } from "../../repository/commit.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { DebtCount } from "../answering/debt-counts.ts";
import type { Debt, StatedDebt } from "../hone-records/hone-record.ts";
import { createRecountedDebt } from "./recounted-debt.ts";

const ORDER = "src/order.ts";

const LEDGER = "hone-records/debt/loop-keyword.json";

const UNCOUNTED_DEBT = {
  kind: "debt",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  reach: {
    reaches: "one-check",
    check: { name: "loop-statement", symptom: { ruleSet: "hone", name: "loop-keyword" } },
  },
  holding: { held: "stated" },
} satisfies Omit<StatedDebt, "file">;

const UNTOUCHED: TouchedSet = { measured: "yes", paths: new Set() };

describe("createRecountedDebt", () => {
  it("lowers each count the run reports as over-counted to what it answers, on a file the change touched", () => {
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");

    const debt: StatedDebt = { ...UNCOUNTED_DEBT, file: order.value, findings: 3 };
    const stale: readonly StaleEntry[] = [
      {
        kind: "record",
        record: {
          reason: "over-counted",
          place: { file: ledger.value, index: 0 },
          debt,
          recorded: 3,
          answered: 1,
        },
      },
    ];
    const touched: TouchedSet = { measured: "yes", paths: new Set([order.value]) };

    const recounted = createRecountedDebt({ report: { stale, debtCounts: [] }, touched });

    expect(recounted).toEqual([{ place: { file: ledger.value, index: 0 }, debt, findings: 1 }]);
  });

  it.each<[string, TouchedSet]>([
    ["unmeasured", { measured: "no", base: { state: "not-given" } }],
    ["left to another run", { measured: "elsewhere" }],
  ])("lowers an over-counted record when the touched set is %s", (_case, touched) => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");

    const debt: StatedDebt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
    const stale: readonly StaleEntry[] = [
      {
        kind: "record",
        record: {
          reason: "over-counted",
          place: { file: ledger.value, index: 1 },
          debt,
          recorded: 2,
          answered: 0,
        },
      },
    ];

    const recounted = createRecountedDebt({ report: { stale, debtCounts: [] }, touched });

    expect(recounted).toEqual([{ place: { file: ledger.value, index: 1 }, debt, findings: 0 }]);
  });

  it("lowers nothing for a stale record that answers nothing, which pruning removes instead", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");

    const stale: readonly StaleEntry[] = [
      {
        kind: "record",
        record: {
          reason: "credited-nothing",
          placed: {
            place: { file: ledger.value, index: 0 },
            record: { ...UNCOUNTED_DEBT, file: order.value, findings: 2 },
          },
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
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");

    const stale: readonly StaleEntry[] = [{ kind: "exclude", exclude: distFolder.value }];

    const recounted = createRecountedDebt({
      report: { stale, debtCounts: [] },
      touched: UNTOUCHED,
    });

    expect(recounted).toEqual([]);
  });

  it("leaves a counted record the run judged and found no slack in", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");

    const debtCounts: readonly DebtCount[] = [
      {
        place: { file: ledger.value, index: 0 },
        debt: { ...UNCOUNTED_DEBT, file: order.value, findings: 1 },
        answered: 1,
        checks: [{ check: "loop-keyword#loop-statement", answered: 1 }],
      },
    ];

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched: UNTOUCHED,
    });

    expect(recounted).toEqual([]);
  });

  it("writes the measured count on untouched carried debt without changing its holding", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");

    const debt: Debt = {
      ...UNCOUNTED_DEBT,
      file: order.value,
      holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
    };
    const debtCounts: readonly DebtCount[] = [
      {
        place: { file: ledger.value, index: 2 },
        debt,
        answered: 2,
        checks: [{ check: "loop-keyword#loop-statement", answered: 2 }],
      },
    ];

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched: UNTOUCHED,
    });

    expect(recounted).toEqual([
      {
        place: { file: ledger.value, index: 2 },
        debt,
        findings: 2,
      },
    ]);
  });

  it("writes no missing count on a file touched by the change", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const touched: TouchedSet = { measured: "yes", paths: new Set([order.value]) };
    const debtCounts: readonly DebtCount[] = [
      {
        place: { file: ledger.value, index: 0 },
        debt: { ...UNCOUNTED_DEBT, file: order.value },
        answered: 1,
        checks: [{ check: "loop-keyword#loop-statement", answered: 1 }],
      },
    ];

    const recounted = createRecountedDebt({ report: { stale: [], debtCounts }, touched });

    expect(recounted).toEqual([]);
  });

  it.each<[string, TouchedSet]>([
    ["unmeasured", { measured: "no", base: { state: "not-given" } }],
    ["left to another run", { measured: "elsewhere" }],
    ["left to a later change", { measured: "later-change" }],
  ])("writes no missing count on a file %s", (_case, touched) => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");

    const debtCounts: readonly DebtCount[] = [
      {
        place: { file: ledger.value, index: 0 },
        debt: { ...UNCOUNTED_DEBT, file: order.value },
        answered: 1,
        checks: [{ check: "loop-keyword#loop-statement", answered: 1 }],
      },
    ];

    const recounted = createRecountedDebt({ report: { stale: [], debtCounts }, touched });

    expect(recounted).toEqual([]);
  });

  it("replaces whole-symptom debt on a file the change left alone with counted debt for each check with findings there, under no-new-findings", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const touched: TouchedSet = {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landing.value,
    };
    const whole: StatedDebt = {
      ...UNCOUNTED_DEBT,
      reach: { reaches: "whole-symptom" },
      file: order.value,
      note: "inherited",
    };
    const place = { file: ledger.value, index: 1 };
    const debtCounts: readonly DebtCount[] = [
      {
        place,
        debt: whole,
        answered: 3,
        checks: [
          { check: "loop-keyword#loop-statement", answered: 3 },
          { check: "loop-keyword#for-each-call", answered: 0 },
        ],
      },
    ];

    const recounted = createRecountedDebt({ report: { stale: [], debtCounts }, touched });

    expect(recounted).toEqual([
      { place, debt: whole, checks: [{ check: "loop-keyword#loop-statement", findings: 3 }] },
    ]);
  });

  it("replaces no whole-symptom debt on a file the change touched", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const touched: TouchedSet = {
      measured: "pinned-ancestor",
      paths: new Set([order.value]),
      landingRevision: landing.value,
    };
    const whole: StatedDebt = {
      ...UNCOUNTED_DEBT,
      reach: { reaches: "whole-symptom" },
      file: order.value,
      findings: 3,
    };
    const debtCounts: readonly DebtCount[] = [
      {
        place: { file: ledger.value, index: 1 },
        debt: whole,
        answered: 3,
        checks: [{ check: "loop-keyword#loop-statement", answered: 3 }],
      },
    ];

    const recounted = createRecountedDebt({ report: { stale: [], debtCounts }, touched });

    expect(recounted).toEqual([]);
  });

  it("leaves whole-symptom debt whole and only writes its missing count under this-run", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const whole: StatedDebt = {
      ...UNCOUNTED_DEBT,
      reach: { reaches: "whole-symptom" },
      file: order.value,
    };
    const place = { file: ledger.value, index: 1 };
    const debtCounts: readonly DebtCount[] = [
      {
        place,
        debt: whole,
        answered: 3,
        checks: [{ check: "loop-keyword#loop-statement", answered: 3 }],
      },
    ];

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched: UNTOUCHED,
    });

    expect(recounted).toEqual([{ place, debt: whole, findings: 3 }]);
  });

  it("keeps whole-symptom debt whole on a file the change left alone when no check has findings there", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const touched: TouchedSet = {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landing.value,
    };
    const whole: StatedDebt = {
      ...UNCOUNTED_DEBT,
      reach: { reaches: "whole-symptom" },
      file: order.value,
      findings: 2,
    };
    const debtCounts: readonly DebtCount[] = [
      {
        place: { file: ledger.value, index: 1 },
        debt: whole,
        answered: 0,
        checks: [{ check: "loop-keyword#loop-statement", answered: 0 }],
      },
    ];

    const recounted = createRecountedDebt({ report: { stale: [], debtCounts }, touched });

    expect(recounted).toEqual([]);
  });

  it("replaces an over-counted whole-symptom debt with counted debt instead of lowering its count, under no-new-findings", () => {
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const touched: TouchedSet = {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landing.value,
    };
    const whole: StatedDebt = {
      ...UNCOUNTED_DEBT,
      reach: { reaches: "whole-symptom" },
      file: order.value,
      findings: 5,
    };
    const place = { file: ledger.value, index: 0 };
    const stale: readonly StaleEntry[] = [
      {
        kind: "record",
        record: { reason: "over-counted", place, debt: whole, recorded: 5, answered: 2 },
      },
    ];
    const debtCounts: readonly DebtCount[] = [
      {
        place,
        debt: whole,
        answered: 2,
        checks: [{ check: "loop-keyword#loop-statement", answered: 2 }],
      },
    ];

    const recounted = createRecountedDebt({ report: { stale, debtCounts }, touched });

    expect(recounted).toEqual([
      { place, debt: whole, checks: [{ check: "loop-keyword#loop-statement", findings: 2 }] },
    ]);
  });
});
