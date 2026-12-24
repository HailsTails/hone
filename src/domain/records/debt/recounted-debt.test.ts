import { assert, describe, expect, it } from "vitest";

import { createCommit } from "../../repository/commit.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import { everyOk } from "../../settings/every-ok.ts";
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
  it.each<{ readonly standing: string; readonly recorded: number; readonly answered: number }>([
    { standing: "above", recorded: 3, answered: 1 },
    { standing: "below", recorded: 1, answered: 4 },
    { standing: "below, at none,", recorded: 0, answered: 5 },
  ])(
    "writes what the run answers over a count $standing it, on a file the change touched",
    ({ recorded, answered }) => {
      const paths = everyOk({ entries: [LEDGER, ORDER] as const, resolve: createRepoPath });
      assert(paths.outcome === "ok");
      const [ledger, order] = paths.value;
      const debt: StatedDebt = { ...UNCOUNTED_DEBT, file: order, findings: recorded };
      const place = { file: ledger, index: 0 };
      const checks: DebtCount["checks"] = [{ check: "loop-keyword#loop-statement", answered }];

      const recounted = createRecountedDebt({
        report: { debtCounts: [{ place, debt, answered, checks }] },
        touched: { measured: "yes", paths: new Set([order]) },
      });

      expect(recounted).toEqual([{ place, debt, findings: answered }]);
    },
  );

  it.each([
    ["untouched by the change", { measured: "yes", paths: new Set<RepoPath>() }],
    ["unmeasured", { measured: "no", base: { state: "not-given" } }],
    ["left to another run", { measured: "elsewhere" }],
    ["left to a later change", { measured: "later-change" }],
  ] as const)("writes a wrong count and a missing count on a file %s", (_case, touched) => {
    const paths = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [order, ledger] = paths.value;
    const counted: StatedDebt = { ...UNCOUNTED_DEBT, file: order, findings: 1 };
    const uncounted: StatedDebt = { ...UNCOUNTED_DEBT, file: order };
    const checks: DebtCount["checks"] = [{ check: "loop-keyword#loop-statement", answered: 2 }];
    const debtCounts: readonly DebtCount[] = [
      { place: { file: ledger, index: 0 }, debt: counted, answered: 2, checks },
      { place: { file: ledger, index: 1 }, debt: uncounted, answered: 2, checks },
    ];

    const recounted = createRecountedDebt({ report: { debtCounts }, touched });

    expect(recounted).toEqual([
      { place: { file: ledger, index: 0 }, debt: counted, findings: 2 },
      { place: { file: ledger, index: 1 }, debt: uncounted, findings: 2 },
    ]);
  });

  it("leaves a count equal to what the run answers", () => {
    const paths = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [order, ledger] = paths.value;

    const debtCounts: readonly DebtCount[] = [
      {
        place: { file: ledger, index: 0 },
        debt: { ...UNCOUNTED_DEBT, file: order, findings: 1 },
        answered: 1,
        checks: [{ check: "loop-keyword#loop-statement", answered: 1 }],
      },
    ];

    const recounted = createRecountedDebt({ report: { debtCounts }, touched: UNTOUCHED });

    expect(recounted).toEqual([]);
  });

  it("writes the measured count on untouched carried debt without changing its holding", () => {
    const paths = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [order, ledger] = paths.value;

    const debt: Debt = {
      ...UNCOUNTED_DEBT,
      file: order,
      holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
    };
    const debtCounts: readonly DebtCount[] = [
      {
        place: { file: ledger, index: 2 },
        debt,
        answered: 2,
        checks: [{ check: "loop-keyword#loop-statement", answered: 2 }],
      },
    ];

    const recounted = createRecountedDebt({
      report: { debtCounts },
      touched: UNTOUCHED,
    });

    expect(recounted).toEqual([
      {
        place: { file: ledger, index: 2 },
        debt,
        findings: 2,
      },
    ]);
  });

  it("writes a missing count on a file the change touched", () => {
    const paths = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [order, ledger] = paths.value;
    const debt: StatedDebt = { ...UNCOUNTED_DEBT, file: order };
    const place = { file: ledger, index: 0 };
    const checks: DebtCount["checks"] = [{ check: "loop-keyword#loop-statement", answered: 1 }];

    const recounted = createRecountedDebt({
      report: { debtCounts: [{ place, debt, answered: 1, checks }] },
      touched: { measured: "yes", paths: new Set([order]) },
    });

    expect(recounted).toEqual([{ place, debt, findings: 1 }]);
  });

  it("replaces whole-symptom debt on a file the change left alone with counted debt for each check with findings there, under no-new-findings", () => {
    const paths = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [order, ledger] = paths.value;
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
      file: order,
      note: "inherited",
    };
    const place = { file: ledger, index: 1 };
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

    const recounted = createRecountedDebt({
      report: { debtCounts },
      touched,
    });

    expect(recounted).toEqual([
      { place, debt: whole, checks: [{ check: "loop-keyword#loop-statement", findings: 3 }] },
    ]);
  });

  it("replaces no whole-symptom debt on a file the change touched", () => {
    const paths = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [order, ledger] = paths.value;
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const touched: TouchedSet = {
      measured: "pinned-ancestor",
      paths: new Set([order]),
      landingRevision: landing.value,
    };
    const whole: StatedDebt = {
      ...UNCOUNTED_DEBT,
      reach: { reaches: "whole-symptom" },
      file: order,
      findings: 3,
    };
    const debtCounts: readonly DebtCount[] = [
      {
        place: { file: ledger, index: 1 },
        debt: whole,
        answered: 3,
        checks: [{ check: "loop-keyword#loop-statement", answered: 3 }],
      },
    ];

    const recounted = createRecountedDebt({
      report: { debtCounts },
      touched,
    });

    expect(recounted).toEqual([]);
  });

  it("leaves whole-symptom debt whole and only writes its missing count under this-run", () => {
    const paths = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [order, ledger] = paths.value;
    const whole: StatedDebt = {
      ...UNCOUNTED_DEBT,
      reach: { reaches: "whole-symptom" },
      file: order,
    };
    const place = { file: ledger, index: 1 };
    const debtCounts: readonly DebtCount[] = [
      {
        place,
        debt: whole,
        answered: 3,
        checks: [{ check: "loop-keyword#loop-statement", answered: 3 }],
      },
    ];

    const recounted = createRecountedDebt({
      report: { debtCounts },
      touched: UNTOUCHED,
    });

    expect(recounted).toEqual([{ place, debt: whole, findings: 3 }]);
  });

  it("keeps whole-symptom debt whole on a file the change left alone when no check has findings there", () => {
    const paths = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [order, ledger] = paths.value;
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
      file: order,
      findings: 2,
    };
    const debtCounts: readonly DebtCount[] = [
      {
        place: { file: ledger, index: 1 },
        debt: whole,
        answered: 0,
        checks: [{ check: "loop-keyword#loop-statement", answered: 0 }],
      },
    ];

    const recounted = createRecountedDebt({
      report: { debtCounts },
      touched,
    });

    expect(recounted).toEqual([{ place: { file: ledger, index: 1 }, debt: whole, findings: 0 }]);
  });

  it("replaces a miscounted whole-symptom debt with counted debt instead of writing its count, under no-new-findings", () => {
    const paths = everyOk({ entries: [ORDER, LEDGER] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [order, ledger] = paths.value;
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
      file: order,
      findings: 5,
    };
    const place = { file: ledger, index: 0 };
    const debtCounts: readonly DebtCount[] = [
      {
        place,
        debt: whole,
        answered: 2,
        checks: [{ check: "loop-keyword#loop-statement", answered: 2 }],
      },
    ];

    const recounted = createRecountedDebt({
      report: { debtCounts },
      touched,
    });

    expect(recounted).toEqual([
      { place, debt: whole, checks: [{ check: "loop-keyword#loop-statement", findings: 2 }] },
    ]);
  });
});
