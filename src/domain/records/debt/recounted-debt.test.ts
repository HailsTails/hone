import { assert, describe, expect, it } from "vitest";

import type { StaleEntry } from "../../report/run-report.ts";
import { createCommit } from "../../repository/commit.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { CheckMeasurement } from "../../runner/check-observations.ts";
import type { DebtCount } from "../answering/debt-counts.ts";
import type { Debt, StatedDebt } from "../hone-records/hone-record.ts";
import {
  createRecountedDebt,
  createUnraisedDebt,
  type RecountedDebt,
  type UnraisedDebt,
} from "./recounted-debt.ts";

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
          inlineExceptions: 0,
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
          inlineExceptions: 0,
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
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#loop-statement", answered: 1, inlineExceptions: 0 }],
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
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#loop-statement", answered: 2, inlineExceptions: 0 }],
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
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#loop-statement", answered: 1, inlineExceptions: 0 }],
      },
    ];

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched,
      baselined: [],
    });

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
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#loop-statement", answered: 1, inlineExceptions: 0 }],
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
        inlineExceptions: 0,
        checks: [
          { check: "loop-keyword#loop-statement", answered: 3, inlineExceptions: 0 },
          { check: "loop-keyword#for-each-call", answered: 0, inlineExceptions: 0 },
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
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#loop-statement", answered: 3, inlineExceptions: 0 }],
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
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#loop-statement", answered: 3, inlineExceptions: 0 }],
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
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#loop-statement", answered: 0, inlineExceptions: 0 }],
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
          inlineExceptions: 0,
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
        inlineExceptions: 0,
        checks: [{ check: "loop-keyword#loop-statement", answered: 2, inlineExceptions: 0 }],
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

describe("createRecountedDebt and createUnraisedDebt, a count written before inline exceptions counted", () => {
  it.each<{
    readonly file: string;
    readonly paths: readonly RepoPath[];
    readonly recorded: number;
    readonly holding: number;
    readonly answered: number;
    readonly baselined: readonly CheckMeasurement[];
    readonly raised: readonly RecountedDebt[];
  }>([
    {
      file: "untouched",
      paths: [],
      recorded: 0,
      holding: 1,
      answered: 1,
      baselined: [],
      raised: [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 0 },
          findings: 1,
          held: 1,
          raisedFrom: 0,
        },
      ],
    },
    {
      file: "untouched",
      paths: [],
      recorded: 0,
      holding: 2,
      answered: 2,
      baselined: [],
      raised: [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 0 },
          findings: 2,
          held: 2,
          raisedFrom: 0,
        },
      ],
    },
    {
      file: "touched",
      paths: [repoPathOf(ORDER)],
      recorded: 0,
      holding: 1,
      answered: 1,
      baselined: [],
      raised: [],
    },
    {
      file: "untouched",
      paths: [],
      recorded: 0,
      holding: 1,
      answered: 3,
      baselined: [],
      raised: [],
    },
    {
      file: "untouched",
      paths: [],
      recorded: 1,
      holding: 2,
      answered: 2,
      baselined: [],
      raised: [],
    },
    {
      file: "touched",
      paths: [repoPathOf(ORDER)],
      recorded: 0,
      holding: 3,
      answered: 5,
      baselined: [{ check: "loop-keyword#loop-statement", file: repoPathOf(ORDER) }],
      raised: [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 0 },
          findings: 5,
          held: 3,
        },
      ],
    },
    {
      file: "touched",
      paths: [repoPathOf(ORDER)],
      recorded: 0,
      holding: 3,
      answered: 5,
      baselined: [],
      raised: [],
    },
  ])(
    "raises a count of $recorded on a $file file holding $holding inline exceptions and answering $answered only by exactly what it holds, or to what it answers where the comparison baselined the pair",
    (row) => {
      const debtCounts: readonly DebtCount[] = [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: row.recorded },
          answered: row.answered,
          inlineExceptions: row.holding,
          checks: [
            {
              check: "loop-keyword#loop-statement",
              answered: row.answered,
              inlineExceptions: row.holding,
            },
          ],
        },
      ];
      const touched: TouchedSet = { measured: "yes", paths: new Set(row.paths) };

      const recounted = createRecountedDebt({
        report: { stale: [], debtCounts },
        touched,
        baselined: row.baselined,
      });

      expect(recounted).toEqual(row.raised);
    },
  );

  it.each<{
    readonly file: string;
    readonly paths: readonly RepoPath[];
    readonly recorded: number;
    readonly holding: number;
    readonly answered: number;
    readonly baselined: readonly CheckMeasurement[];
    readonly left: readonly UnraisedDebt[];
  }>([
    { file: "untouched", paths: [], recorded: 0, holding: 1, answered: 1, baselined: [], left: [] },
    {
      file: "touched",
      paths: [repoPathOf(ORDER)],
      recorded: 0,
      holding: 1,
      answered: 1,
      baselined: [],
      left: [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 0 },
          answered: 1,
          inlineExceptions: 1,
          recorded: 0,
          because: "touched",
        },
      ],
    },
    {
      file: "untouched",
      paths: [],
      recorded: 0,
      holding: 1,
      answered: 3,
      baselined: [],
      left: [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 0 },
          answered: 3,
          inlineExceptions: 1,
          recorded: 0,
          because: "beyond-inline-exceptions",
        },
      ],
    },
    {
      file: "untouched",
      paths: [],
      recorded: 1,
      holding: 2,
      answered: 2,
      baselined: [],
      left: [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 1 },
          answered: 2,
          inlineExceptions: 2,
          recorded: 1,
          because: "beyond-inline-exceptions",
        },
      ],
    },
    {
      file: "touched",
      paths: [repoPathOf(ORDER)],
      recorded: 0,
      holding: 3,
      answered: 5,
      baselined: [{ check: "loop-keyword#loop-statement", file: repoPathOf(ORDER) }],
      left: [],
    },
    {
      file: "touched",
      paths: [repoPathOf(ORDER)],
      recorded: 0,
      holding: 3,
      answered: 5,
      baselined: [],
      left: [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 0 },
          answered: 5,
          inlineExceptions: 3,
          recorded: 0,
          because: "beyond-inline-exceptions",
        },
      ],
    },
  ])(
    "leaves a count of $recorded on a $file file holding $holding inline exceptions and answering $answered unraised only when the change touched it or what it holds does not explain the difference and the comparison did not baseline the pair",
    (row) => {
      const debtCounts: readonly DebtCount[] = [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: row.recorded },
          answered: row.answered,
          inlineExceptions: row.holding,
          checks: [
            {
              check: "loop-keyword#loop-statement",
              answered: row.answered,
              inlineExceptions: row.holding,
            },
          ],
        },
      ];
      const touched: TouchedSet = { measured: "yes", paths: new Set(row.paths) };

      const unraised = createUnraisedDebt({
        report: { debtCounts },
        touched,
        baselined: row.baselined,
      });

      expect(unraised).toEqual(row.left);
    },
  );
});

describe("createRecountedDebt and createUnraisedDebt, a count that says the inline exceptions it holds", () => {
  it.each<{
    readonly held: string;
    readonly debt: Debt;
    readonly raised: readonly RecountedDebt[];
    readonly left: readonly UnraisedDebt[];
  }>([
    {
      held: "no held",
      debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 1 },
      raised: [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 1 },
          findings: 2,
          held: 1,
          raisedFrom: 1,
        },
      ],
      left: [],
    },
    {
      held: "held 1",
      debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 1, held: 1 },
      raised: [],
      left: [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 1, held: 1 },
          answered: 2,
          inlineExceptions: 1,
          recorded: 1,
          because: "inline-exceptions-counted",
        },
      ],
    },
  ])(
    "raises a count of 1 answering 2 with one inline exception held on an untouched file only when the record does not say held, with $held",
    (row) => {
      const debtCounts: readonly DebtCount[] = [
        {
          place: { file: repoPathOf(LEDGER), index: 0 },
          debt: row.debt,
          answered: 2,
          inlineExceptions: 1,
          checks: [{ check: "loop-keyword#loop-statement", answered: 2, inlineExceptions: 1 }],
        },
      ];

      const recounted = createRecountedDebt({
        report: { stale: [], debtCounts },
        touched: UNTOUCHED,
        baselined: [],
      });
      const unraised = createUnraisedDebt({
        report: { debtCounts },
        touched: UNTOUCHED,
        baselined: [],
      });

      expect({ recounted, unraised }).toEqual({ recounted: row.raised, unraised: row.left });
    },
  );

  it("lowers an over-counted count to what it answers, saying the inline exceptions the over-counted record carries", () => {
    const place = { file: repoPathOf(LEDGER), index: 0 };
    const debt: Debt = { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER), findings: 4, held: 2 };
    const stale: readonly StaleEntry[] = [
      {
        kind: "record",
        record: {
          reason: "over-counted",
          inlineExceptions: 1,
          place,
          debt,
          recorded: 4,
          answered: 2,
        },
      },
    ];

    const recounted = createRecountedDebt({
      report: { stale, debtCounts: [] },
      touched: { measured: "yes", paths: new Set([repoPathOf(ORDER)]) },
      baselined: [],
    });

    expect(recounted).toEqual([{ place, debt, findings: 2, held: 1 }]);
  });

  it("fills a missing count on an untouched file, saying the inline exceptions that count holds", () => {
    const place = { file: repoPathOf(LEDGER), index: 0 };
    const debt: Debt = { ...UNCOUNTED_DEBT, file: repoPathOf(ORDER) };
    const debtCounts: readonly DebtCount[] = [
      {
        place,
        debt,
        answered: 3,
        inlineExceptions: 1,
        checks: [{ check: "loop-keyword#loop-statement", answered: 3, inlineExceptions: 1 }],
      },
    ];

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched: UNTOUCHED,
      baselined: [],
    });

    expect(recounted).toEqual([{ place, debt, findings: 3, held: 1 }]);
  });

  it("replaces whole-symptom debt with counted debt per check, each saying the inline exceptions its count holds", () => {
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const place = { file: repoPathOf(LEDGER), index: 0 };
    const whole: Debt = {
      ...UNCOUNTED_DEBT,
      reach: { reaches: "whole-symptom" },
      file: repoPathOf(ORDER),
    };
    const debtCounts: readonly DebtCount[] = [
      {
        place,
        debt: whole,
        answered: 3,
        inlineExceptions: 1,
        checks: [
          { check: "loop-keyword#loop-statement", answered: 2, inlineExceptions: 1 },
          { check: "loop-keyword#for-each-call", answered: 1, inlineExceptions: 0 },
        ],
      },
    ];

    const recounted = createRecountedDebt({
      report: { stale: [], debtCounts },
      touched: { measured: "pinned-ancestor", paths: new Set(), landingRevision: landing.value },
      baselined: [],
    });

    expect(recounted).toEqual([
      {
        place,
        debt: whole,
        checks: [
          { check: "loop-keyword#loop-statement", findings: 2, held: 1 },
          { check: "loop-keyword#for-each-call", findings: 1 },
        ],
      },
    ]);
  });
});
