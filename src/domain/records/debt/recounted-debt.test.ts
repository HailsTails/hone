import { assert, describe, expect, it } from "vitest";

import type { StaleEntry } from "../../report/run-report.ts";
import { createCommit } from "../../repository/commit.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { DebtCount } from "../answering/debt-counts.ts";
import type { Debt, StatedDebt } from "../hone-records/hone-record.ts";
import { createRecountedDebt, createUnraisedDebt } from "./recounted-debt.ts";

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

const createDebtCounts = (request: {
  readonly ledger: RepoPath;
  readonly order: RepoPath;
  readonly recorded: number;
  readonly answered: number;
}): readonly DebtCount[] => [
  {
    place: { file: request.ledger, index: 0 },
    debt: { ...UNCOUNTED_DEBT, file: request.order, findings: request.recorded },
    answered: request.answered,
    checks: [{ check: "loop-keyword#loop-statement", answered: request.answered }],
  },
];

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

    const recounted = createRecountedDebt({
      report: { stale, debtCounts: [] },
      touched,
      baselined: [],
    });

    expect(recounted).toEqual([{ place: { file: ledger.value, index: 0 }, debt, findings: 1 }]);
  });

  it.each([
    ["unmeasured", { measured: "no", base: { state: "not-given" } }],
    ["left to another run", { measured: "elsewhere" }],
  ] as const)("lowers an over-counted record when the touched set is %s", (_case, touched) => {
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

    const recounted = createRecountedDebt({
      report: { stale, debtCounts: [] },
      touched,
      baselined: [],
    });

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
      baselined: [],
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
      baselined: [],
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
      baselined: [],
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
      baselined: [],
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

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched,
      baselined: [],
    });

    expect(recounted).toEqual([]);
  });

  it.each([
    ["unmeasured", { measured: "no", base: { state: "not-given" } }],
    ["left to another run", { measured: "elsewhere" }],
    ["left to a later change", { measured: "later-change" }],
  ] as const)("writes no missing count on a file %s", (_case, touched) => {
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

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched,
      baselined: [],
    });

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

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched,
      baselined: [],
    });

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

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched,
      baselined: [],
    });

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
      baselined: [],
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

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched,
      baselined: [],
    });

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
        record: {
          reason: "over-counted",
          place,
          debt: whole,
          recorded: 5,
          answered: 2,
        },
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

    const recounted = createRecountedDebt({
      report: { stale, debtCounts },
      touched,
      baselined: [],
    });

    expect(recounted).toEqual([
      { place, debt: whole, checks: [{ check: "loop-keyword#loop-statement", findings: 2 }] },
    ]);
  });
});

describe("createRecountedDebt and createUnraisedDebt, a count below what the run answers", () => {
  it.each([
    {
      recorded: 0,
      answered: 1,
      raised: [
        {
          place: { file: LEDGER, index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: ORDER, findings: 0 },
          findings: 1,
          raisedFrom: 0,
        },
      ],
    },
    {
      recorded: 1,
      answered: 4,
      raised: [
        {
          place: { file: LEDGER, index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: ORDER, findings: 1 },
          findings: 4,
          raisedFrom: 1,
        },
      ],
    },
    { recorded: 2, answered: 2, raised: [] },
  ] as const)(
    "raises a count of $recorded answering $answered on an untouched file to what it answers only when the change leaves the file untouched or the comparison baselined the pair",
    ({ recorded, answered, raised }) => {
      const ledger = createRepoPath(LEDGER);
      assert(ledger.outcome === "ok");
      const order = createRepoPath(ORDER);
      assert(order.outcome === "ok");
      const debtCounts = createDebtCounts({
        ledger: ledger.value,
        order: order.value,
        recorded,
        answered,
      });

      const recounted = createRecountedDebt({
        report: { stale: [], debtCounts },
        touched: UNTOUCHED,
        baselined: [],
      });

      expect(recounted).toEqual(raised);
    },
  );

  it("raises a count of 1 answering 4 on a touched file to what it answers only when the change leaves the file untouched or the comparison baselined the pair", () => {
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const debtCounts = createDebtCounts({
      ledger: ledger.value,
      order: order.value,
      recorded: 1,
      answered: 4,
    });
    const touched: TouchedSet = { measured: "yes", paths: new Set([order.value]) };

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched,
      baselined: [],
    });

    expect(recounted).toEqual([]);
  });

  it("raises a count of 0 answering 5 on a touched file to what it answers only when the change leaves the file untouched or the comparison baselined the pair", () => {
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const debtCounts = createDebtCounts({
      ledger: ledger.value,
      order: order.value,
      recorded: 0,
      answered: 5,
    });
    const touched: TouchedSet = { measured: "yes", paths: new Set([order.value]) };

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched,
      baselined: [{ check: "loop-keyword#loop-statement", file: order.value }],
    });

    expect(recounted).toEqual([
      {
        place: { file: LEDGER, index: 0 },
        debt: { ...UNCOUNTED_DEBT, file: ORDER, findings: 0 },
        findings: 5,
      },
    ]);
  });

  it("raises a count of 1 answering 4 on an unjudged file to what it answers only when the change leaves the file untouched or the comparison baselined the pair", () => {
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const debtCounts = createDebtCounts({
      ledger: ledger.value,
      order: order.value,
      recorded: 1,
      answered: 4,
    });

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched: { measured: "elsewhere" },
      baselined: [],
    });

    expect(recounted).toEqual([]);
  });

  it("leaves a count of 1 answering 4 on an untouched file unraised only when the change touched it and the comparison did not baseline the pair", () => {
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const debtCounts = createDebtCounts({
      ledger: ledger.value,
      order: order.value,
      recorded: 1,
      answered: 4,
    });
    const touched: TouchedSet = { measured: "yes", paths: new Set() };

    const unraised = createUnraisedDebt({ report: { debtCounts }, touched, baselined: [] });

    expect(unraised).toEqual([]);
  });

  it("leaves a count of 1 answering 4 on a touched file unraised only when the change touched it and the comparison did not baseline the pair", () => {
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const debtCounts = createDebtCounts({
      ledger: ledger.value,
      order: order.value,
      recorded: 1,
      answered: 4,
    });
    const touched: TouchedSet = { measured: "yes", paths: new Set([order.value]) };

    const unraised = createUnraisedDebt({ report: { debtCounts }, touched, baselined: [] });

    expect(unraised).toEqual([
      {
        place: { file: LEDGER, index: 0 },
        debt: { ...UNCOUNTED_DEBT, file: ORDER, findings: 1 },
        answered: 4,
        recorded: 1,
      },
    ]);
  });

  it("leaves a count of 1 answering 4 on a touched file unraised only when the change touched it and the comparison did not baseline the pair, unless the pair is baselined", () => {
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const debtCounts = createDebtCounts({
      ledger: ledger.value,
      order: order.value,
      recorded: 1,
      answered: 4,
    });
    const touched: TouchedSet = { measured: "yes", paths: new Set([order.value]) };

    const unraised = createUnraisedDebt({
      report: { debtCounts },
      touched,
      baselined: [{ check: "loop-keyword#loop-statement", file: order.value }],
    });

    expect(unraised).toEqual([]);
  });
});
