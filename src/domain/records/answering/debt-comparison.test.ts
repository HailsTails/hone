import { assert, expect, it } from "vitest";

import { createCommit } from "../../repository/commit.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import type { CheckMeasurement } from "../../runner/check-observations.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import { compareDebt, type DebtComparisonIssue } from "./debt-comparison.ts";
import { createFindingCounts } from "./finding-counts.ts";

const ORDER = repoPathOf("src/order.ts");
const RECEIPT = repoPathOf("src/receipt.ts");
const LEDGER = repoPathOf("hone-records/debt/loop-keyword.json");
const ORDER_LOOP: CheckMeasurement = { check: "loop-keyword#loop-statement", file: ORDER };
const RECEIPT_LOOP: CheckMeasurement = { check: ORDER_LOOP.check, file: RECEIPT };
const UNCOUNTED_DEBT: Debt = {
  kind: "debt",
  file: ORDER,
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  reach: {
    reaches: "one-check",
    check: { name: "loop-statement", symptom: { ruleSet: "hone", name: "loop-keyword" } },
  },
  holding: { held: "stated" },
};
const DEBT: Debt = { ...UNCOUNTED_DEBT, findings: 2 };
const compareWithoutAllowances = (request: Omit<Parameters<typeof compareDebt>[0], "answered">) =>
  compareDebt({ ...request, answered: createFindingCounts({ findings: request.findings }) });

const DEBT_PLACEMENT = { place: { file: LEDGER, index: 0 }, record: DEBT };
const SCOPE = {
  kind: "scoped",
  pairs: [ORDER_LOOP, RECEIPT_LOOP],
  inapplicable: [],
} satisfies Parameters<typeof compareDebt>[0]["coverage"];

const MEASURED_INPUT: Omit<Parameters<typeof compareWithoutAllowances>[0], "touched"> = {
  base: { measured: "yes", placements: [DEBT_PLACEMENT] },
  records: [DEBT_PLACEMENT],
  changed: new Set([ORDER]),
  renamed: new Map(),
  ruleSets: ["hone"],
  coverage: SCOPE,
  findings: [ORDER_LOOP, ORDER_LOOP],
  measured: [ORDER_LOOP, RECEIPT_LOOP],
  exceptions: [],
  projection: "current",
  totals: [{ check: ORDER_LOOP.check, landing: 2, observed: 2, files: [ORDER] }],
};

it("holds the same number of findings with no anchor identity", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const linesShifted = { ...ORDER_LOOP, anchor: { line: 20, column: 0 } };
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    findings: [ORDER_LOOP, linesShifted],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("fails a check whose total across the changed files rises above its landing total", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([ORDER, RECEIPT]),
    findings: [ORDER_LOOP, RECEIPT_LOOP, ORDER_LOOP],
    totals: [{ check: ORDER_LOOP.check, landing: 2, observed: 3, files: [ORDER, RECEIPT] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      kind: "increased",
      check: ORDER_LOOP.check,
      files: [ORDER, RECEIPT],
      ceiling: 2,
      observed: 3,
    },
  ]);
});

it("passes a split that keeps the check's total across the changed files at landing", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    records: [
      { place: { file: LEDGER, index: 0 }, record: { ...DEBT, findings: 1 } },
      { place: { file: LEDGER, index: 1 }, record: { ...DEBT, file: RECEIPT, findings: 1 } },
    ],
    changed: new Set([ORDER, RECEIPT]),
    findings: [ORDER_LOOP, RECEIPT_LOOP],
    totals: [{ check: ORDER_LOOP.check, landing: 2, observed: 2, files: [ORDER, RECEIPT] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("passes a pure move whose debt follows the file to its new path", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");

  const request = {
    ...MEASURED_INPUT,
    records: [{ place: { file: LEDGER, index: 0 }, record: { ...DEBT, file: RECEIPT } }],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([ORDER, RECEIPT]),
    findings: [RECEIPT_LOOP, RECEIPT_LOOP],
    totals: [{ check: ORDER_LOOP.check, landing: 2, observed: 2, files: [RECEIPT] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("passes an edited move that keeps its count while it answers fewer findings at the new path", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");

  const request = {
    ...MEASURED_INPUT,
    records: [{ place: { file: LEDGER, index: 0 }, record: { ...DEBT, file: RECEIPT } }],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([RECEIPT]),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([ORDER, RECEIPT]),
    renamed: new Map([[RECEIPT, { basePath: ORDER, content: "edited" }]]),
    findings: [RECEIPT_LOOP],
    totals: [{ check: ORDER_LOOP.check, landing: 2, observed: 1, files: [RECEIPT] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it.each<{
  readonly name: string;
  readonly findings: number;
  readonly issues: readonly DebtComparisonIssue[];
}>([
  {
    name: "fails while the new file's count is above what the run answers",
    findings: 3,
    issues: [{ ...RECEIPT_LOOP, kind: "head-record-changed", recorded: 3, answered: 2 }],
  },
  {
    name: "passes once the new file's count is lowered to what the run answers",
    findings: 2,
    issues: [],
  },
])("in a split whose new file then lost a finding, $name", ({ findings, issues }) => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    base: {
      measured: "yes",
      placements: [{ ...DEBT_PLACEMENT, record: { ...DEBT, findings: 5 } }],
    },
    records: [
      { place: { file: LEDGER, index: 0 }, record: { ...DEBT, findings: 2 } },
      { place: { file: LEDGER, index: 1 }, record: { ...DEBT, file: RECEIPT, findings } },
    ],
    changed: new Set([ORDER, RECEIPT]),
    findings: [ORDER_LOOP, ORDER_LOOP, RECEIPT_LOOP, RECEIPT_LOOP],
    totals: [{ check: ORDER_LOOP.check, landing: 5, observed: 4, files: [ORDER, RECEIPT] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual(issues);
});

it("fails a head count raised above landing even when it equals the count the record answers, and charges the findings against the landing total", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    records: [{ place: { file: LEDGER, index: 0 }, record: { ...DEBT, findings: 3 } }],
    findings: [ORDER_LOOP, ORDER_LOOP, ORDER_LOOP],
    totals: [{ check: ORDER_LOOP.check, landing: 2, observed: 3, files: [ORDER] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "head-record-changed", recorded: 3, answered: 3 },
    { kind: "increased", check: ORDER_LOOP.check, files: [ORDER], ceiling: 2, observed: 3 },
  ]);
});

it("fails a head count raised above the findings the run answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    records: [{ place: { file: LEDGER, index: 0 }, record: { ...DEBT, findings: 10 } }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "head-record-changed", recorded: 10, answered: 2 },
  ]);
});

it.each([1, 2])(
  "passes a head count of %s, kept at landing or lowered to what the run answers",
  (findings) => {
    const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingRevisionCommit.outcome === "ok");
    const request = {
      ...MEASURED_INPUT,
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([ORDER]),
        landingRevision: landingRevisionCommit.value,
      },
      records: [{ place: { file: LEDGER, index: 0 }, record: { ...DEBT, findings } }],
      findings: [ORDER_LOOP],
      totals: [{ check: ORDER_LOOP.check, landing: 2, observed: 1, files: [ORDER] }],
    } satisfies Parameters<typeof compareWithoutAllowances>[0];

    const compared = compareWithoutAllowances(request);

    expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
  },
);

it.each<{ readonly name: string; readonly current: Debt; readonly recorded: number | undefined }>([
  { name: "removed", current: UNCOUNTED_DEBT, recorded: undefined },
  { name: "lowered below what the run answers", current: { ...DEBT, findings: 0 }, recorded: 0 },
])("fails a head count $name", ({ current, recorded }) => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    records: [{ place: { file: LEDGER, index: 0 }, record: current }],
    findings: [ORDER_LOOP],
    totals: [{ check: ORDER_LOOP.check, landing: 2, observed: 1, files: [ORDER] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "head-record-changed", recorded, answered: 1 },
  ]);
});

it("refuses a missing landing count on a changed file even when the head fills it", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    base: {
      measured: "yes",
      placements: [{ place: { file: LEDGER, index: 0 }, record: UNCOUNTED_DEBT }],
    },
    records: [DEBT_PLACEMENT],
    totals: [{ check: ORDER_LOOP.check, landing: undefined, observed: 2, files: [ORDER] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ ...ORDER_LOOP, kind: "base-count-missing" }]);
});

it("takes an untouched file's head count as its baseline when it equals what the run answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const uncountedReceipt = { ...UNCOUNTED_DEBT, file: RECEIPT };
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    base: {
      measured: "yes",
      placements: [DEBT_PLACEMENT, { place: { file: LEDGER, index: 1 }, record: uncountedReceipt }],
    },
    records: [
      DEBT_PLACEMENT,
      { place: { file: LEDGER, index: 1 }, record: { ...uncountedReceipt, findings: 1 } },
      { place: { file: LEDGER, index: 2 }, record: { ...DEBT, file: LEDGER, findings: 0 } },
    ],
    findings: [ORDER_LOOP, ORDER_LOOP, RECEIPT_LOOP],
    measured: [ORDER_LOOP, RECEIPT_LOOP, { check: ORDER_LOOP.check, file: LEDGER }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("fails an untouched file's head count that equals neither landing nor the count the record answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    records: [
      DEBT_PLACEMENT,
      { place: { file: LEDGER, index: 1 }, record: { ...DEBT, file: RECEIPT, findings: 3 } },
    ],
    findings: [ORDER_LOOP, ORDER_LOOP, RECEIPT_LOOP],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...RECEIPT_LOOP, kind: "head-record-changed", recorded: 3, answered: 1 },
  ]);
});

it("reports the coverage problem of an untouched head count it cannot read", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    records: [
      DEBT_PLACEMENT,
      { place: { file: LEDGER, index: 1 }, record: { ...DEBT, file: RECEIPT, findings: 0 } },
    ],
    exceptions: [{ ...RECEIPT_LOOP, kind: "ignore" }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ ...RECEIPT_LOOP, kind: "suppressed" }]);
});

it("judges missing and suppressed coverage only on changed files", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    findings: [],
    measured: [ORDER_LOOP],
    exceptions: [{ ...ORDER_LOOP, kind: "ignore" }],
    totals: [{ check: ORDER_LOOP.check, landing: 2, observed: 0, files: [] }],
  };

  const onlyOrder = compareWithoutAllowances(request);
  const both = compareWithoutAllowances({ ...request, changed: new Set([ORDER, RECEIPT]) });

  expect(onlyOrder.issues).toEqual([{ ...ORDER_LOOP, kind: "suppressed" }]);
  expect(both.issues).toEqual([
    { ...ORDER_LOOP, kind: "suppressed" },
    { ...RECEIPT_LOOP, kind: "unmeasured" },
  ]);
});

it("refuses presence-only debt even with a measured zero", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const { findings: _count, ...presence } = DEBT;
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    base: {
      measured: "yes",
      placements: [{ ...DEBT_PLACEMENT, record: presence }],
    },
    records: [{ place: { file: LEDGER, index: 0 }, record: presence }],
    findings: [],
    totals: [{ check: ORDER_LOOP.check, landing: undefined, observed: 0, files: [] }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ ...ORDER_LOOP, kind: "base-count-missing" }]);
});

it("refuses stale projection coverage and partially read landing data", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    base: { measured: "partial", placements: [] },
    projection: "unmeasured",
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ kind: "base-refused" }, { kind: "projection-unmeasured" }]);
});

it("checks a finding even when the engine also marked its pair inapplicable", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    coverage: { ...SCOPE, inapplicable: [ORDER_LOOP, RECEIPT_LOOP] },
    measured: [],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ ...ORDER_LOOP, kind: "unmeasured" }]);
});

it("refuses whole-check suppression even when the file check was inapplicable", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([ORDER, RECEIPT]),
    measured: [],
    findings: [],
    coverage: { ...SCOPE, inapplicable: [ORDER_LOOP, RECEIPT_LOOP] },
    exceptions: [
      {
        kind: "command-line-option",
        check: ORDER_LOOP.check,
        location: repoPathOf("package.json"),
        script: "typecheck",
        option: "--noCheck",
        cause: { kind: "weakens-run" },
      },
    ],
    totals: [],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "suppressed" },
    { ...RECEIPT_LOOP, kind: "suppressed" },
  ]);
});

it("refuses measured changes without proof of the pinned landing", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");

  const compared = compareWithoutAllowances({
    ...MEASURED_INPUT,
    touched: { measured: "yes", paths: new Set([ORDER]) },
  });

  expect(compared.issues).toEqual([{ kind: "base-unavailable" }]);
});

it("names a landing outside HEAD's history while its base is unavailable", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");

  const compared = compareDebt({
    ...MEASURED_INPUT,
    answered: createFindingCounts({ findings: MEASURED_INPUT.findings }),
    touched: {
      measured: "no",
      base: { state: "landing-outside-history", revision: landingRevisionCommit.value },
    },
  });

  expect(compared).toEqual({
    revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0",
    issues: [{ kind: "base-unavailable" }],
  });
});

it("names a base that shares no history with HEAD while its base is unavailable", () => {
  const compared = compareDebt({
    ...MEASURED_INPUT,
    answered: createFindingCounts({ findings: MEASURED_INPUT.findings }),
    touched: { measured: "no", base: { state: "without-merge-base", revision: "origin/main" } },
  });

  expect(compared).toEqual({ revision: "origin/main", issues: [{ kind: "base-unavailable" }] });
});

it("refuses an external rule set or changed settings", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");

  const compared = compareWithoutAllowances({
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([repoPathOf("hone.config.json")]),
      landingRevision: landingRevisionCommit.value,
    },
    ruleSets: [{ name: ruleSetNameOf("acme") }],
  });

  expect(compared.issues).toEqual([{ kind: "settings-changed" }, { kind: "external-checks" }]);
});

it("requires landing debt to be check-specific", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const whole: Debt = { ...DEBT, reach: { reaches: "whole-symptom" } };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    base: { measured: "yes", placements: [{ ...DEBT_PLACEMENT, record: whole }] },
    records: [],
    findings: [],
    totals: [],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { kind: "whole-symptom", file: ORDER, symptom: "loop-keyword" },
  ]);
});

it("refuses ambiguous duplicate landing counts", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const duplicate = { ...DEBT, findings: 4 };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    base: {
      measured: "yes",
      placements: [DEBT_PLACEMENT, { place: { file: LEDGER, index: 1 }, record: duplicate }],
    },
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ kind: "base-refused" }]);
});

it("passes a head count of 2 against a landing of 3 when the record answers 2 of the 3 findings, with the check's total of 3 held at its landing of 3", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const landing = { place: { file: LEDGER, index: 0 }, record: { ...DEBT, findings: 3 } };
  const head = { place: { file: LEDGER, index: 0 }, record: { ...DEBT, findings: 2 } };

  const compared = compareDebt({
    ...MEASURED_INPUT,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([ORDER]),
      landingRevision: landingRevisionCommit.value,
    },
    base: { measured: "yes", placements: [landing] },
    records: [head],
    findings: [ORDER_LOOP, ORDER_LOOP, ORDER_LOOP],
    answered: createFindingCounts({ findings: [ORDER_LOOP, ORDER_LOOP] }),
    totals: [{ check: ORDER_LOOP.check, landing: 3, observed: 3, files: [ORDER] }],
  });

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});
