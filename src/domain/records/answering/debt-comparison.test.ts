import { assert, expect, it } from "vitest";

import type { Commit } from "../../repository/commit-types.ts";
import { createCommit } from "../../repository/commit.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import type { CheckMeasurement } from "../../runner/check-observations.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import { compareDebt, type DebtComparisonIssue } from "./debt-comparison.ts";
import { createFindingCounts } from "./finding-counts.ts";

const ORDER = "src/order.ts";
const RECEIPT = "src/receipt.ts";
const LEDGER = "hone-records/debt/loop-keyword.json";
const LOOP_STATEMENT: CheckMeasurement["check"] = "loop-keyword#loop-statement";
const UNCOUNTED_DEBT = {
  kind: "debt",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  reach: {
    reaches: "one-check",
    check: { name: "loop-statement", symptom: { ruleSet: "hone", name: "loop-keyword" } },
  },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;
const compareWithoutAllowances = (request: Omit<Parameters<typeof compareDebt>[0], "answered">) =>
  compareDebt({ ...request, answered: createFindingCounts({ findings: request.findings }) });

const createComparisonInputs = (request: {
  readonly order: RepoPath;
  readonly receipt: RepoPath;
  readonly ledger: RepoPath;
  readonly landing: Commit;
}) => {
  const orderLoop: CheckMeasurement = { check: LOOP_STATEMENT, file: request.order };
  const receiptLoop: CheckMeasurement = { check: LOOP_STATEMENT, file: request.receipt };
  const uncountedDebt: Debt = { ...UNCOUNTED_DEBT, file: request.order };
  const debt: Debt = { ...uncountedDebt, findings: 2 };
  const debtPlacement = { place: { file: request.ledger, index: 0 }, record: debt };
  const scope = {
    kind: "scoped",
    pairs: [orderLoop, receiptLoop],
    inapplicable: [],
  } satisfies Parameters<typeof compareDebt>[0]["coverage"];
  const measuredInput: Parameters<typeof compareWithoutAllowances>[0] = {
    base: { measured: "yes", placements: [debtPlacement] },
    records: [debtPlacement],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([request.order]),
      landingRevision: request.landing,
    },
    changed: new Set([request.order]),
    renamed: new Map(),
    ruleSets: ["hone"],
    coverage: scope,
    findings: [orderLoop, orderLoop],
    measured: [orderLoop, receiptLoop],
    exceptions: [],
    projection: "current",
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 2, files: [request.order] }],
  };
  return { orderLoop, receiptLoop, uncountedDebt, debt, debtPlacement, scope, measuredInput };
};

it("holds the same number of findings with no anchor identity", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const linesShifted = { ...inputs.orderLoop, anchor: { line: 20, column: 0 } };
  const request = { ...inputs.measuredInput, findings: [inputs.orderLoop, linesShifted] };

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("fails a check whose total across the changed files rises above its landing total", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    changed: new Set([order.value, receipt.value]),
    findings: [inputs.orderLoop, inputs.receiptLoop, inputs.orderLoop],
    totals: [
      { check: LOOP_STATEMENT, landing: 2, observed: 3, files: [order.value, receipt.value] },
    ],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      kind: "increased",
      check: LOOP_STATEMENT,
      files: [order.value, receipt.value],
      ceiling: 2,
      observed: 3,
    },
  ]);
});

it("passes a split that keeps the check's total across the changed files at landing", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...inputs.debt, findings: 1 } },
      {
        place: { file: ledger.value, index: 1 },
        record: { ...inputs.debt, file: receipt.value, findings: 1 },
      },
    ],
    changed: new Set([order.value, receipt.value]),
    findings: [inputs.orderLoop, inputs.receiptLoop],
    totals: [
      { check: LOOP_STATEMENT, landing: 2, observed: 2, files: [order.value, receipt.value] },
    ],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("passes a pure move whose debt follows the file to its new path", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...inputs.debt, file: receipt.value } },
    ],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([order.value, receipt.value]),
    findings: [inputs.receiptLoop, inputs.receiptLoop],
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 2, files: [receipt.value] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("passes an edited move that keeps its count while it answers fewer findings at the new path", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...inputs.debt, file: receipt.value } },
    ],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([receipt.value]),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([order.value, receipt.value]),
    renamed: new Map([[receipt.value, { basePath: order.value, content: "edited" }]]),
    findings: [inputs.receiptLoop],
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 1, files: [receipt.value] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("in a split whose new file then lost a finding, fails while the new file's count is above what the run answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    base: {
      measured: "yes",
      placements: [{ ...inputs.debtPlacement, record: { ...inputs.debt, findings: 5 } }],
    },
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...inputs.debt, findings: 2 } },
      {
        place: { file: ledger.value, index: 1 },
        record: { ...inputs.debt, file: receipt.value, findings: 3 },
      },
    ],
    changed: new Set([order.value, receipt.value]),
    findings: [inputs.orderLoop, inputs.orderLoop, inputs.receiptLoop, inputs.receiptLoop],
    totals: [
      { check: LOOP_STATEMENT, landing: 5, observed: 4, files: [order.value, receipt.value] },
    ],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...inputs.receiptLoop, kind: "head-record-changed", recorded: 3, answered: 2 },
  ]);
});

it("in a split whose new file then lost a finding, passes once the new file's count is lowered to what the run answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    base: {
      measured: "yes",
      placements: [{ ...inputs.debtPlacement, record: { ...inputs.debt, findings: 5 } }],
    },
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...inputs.debt, findings: 2 } },
      {
        place: { file: ledger.value, index: 1 },
        record: { ...inputs.debt, file: receipt.value, findings: 2 },
      },
    ],
    changed: new Set([order.value, receipt.value]),
    findings: [inputs.orderLoop, inputs.orderLoop, inputs.receiptLoop, inputs.receiptLoop],
    totals: [
      { check: LOOP_STATEMENT, landing: 5, observed: 4, files: [order.value, receipt.value] },
    ],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([]);
});

it("fails a head count raised above landing even when it equals the count the record answers, and charges the findings against the landing total", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    records: [{ place: { file: ledger.value, index: 0 }, record: { ...inputs.debt, findings: 3 } }],
    findings: [inputs.orderLoop, inputs.orderLoop, inputs.orderLoop],
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 3, files: [order.value] }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...inputs.orderLoop, kind: "head-record-changed", recorded: 3, answered: 3 },
    { kind: "increased", check: LOOP_STATEMENT, files: [order.value], ceiling: 2, observed: 3 },
  ]);
});

it("fails a head count raised above the findings the run answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...inputs.debt, findings: 10 } },
    ],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...inputs.orderLoop, kind: "head-record-changed", recorded: 10, answered: 2 },
  ]);
});

it.each([1, 2])(
  "passes a head count of %s, kept at landing or lowered to what the run answers",
  (findings) => {
    const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingRevisionCommit.outcome === "ok");
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const receipt = createRepoPath(RECEIPT);
    assert(receipt.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const inputs = createComparisonInputs({
      landing: landingRevisionCommit.value,
      order: order.value,
      receipt: receipt.value,
      ledger: ledger.value,
    });
    const request = {
      ...inputs.measuredInput,
      records: [{ place: { file: ledger.value, index: 0 }, record: { ...inputs.debt, findings } }],
      findings: [inputs.orderLoop],
      totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 1, files: [order.value] }],
    };

    const compared = compareWithoutAllowances(request);

    expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
  },
);

it("fails a head count removed", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    records: [{ place: { file: ledger.value, index: 0 }, record: inputs.uncountedDebt }],
    findings: [inputs.orderLoop],
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 1, files: [order.value] }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...inputs.orderLoop, kind: "head-record-changed", recorded: undefined, answered: 1 },
  ]);
});

it("fails a head count lowered below what the run answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    records: [{ place: { file: ledger.value, index: 0 }, record: { ...inputs.debt, findings: 0 } }],
    findings: [inputs.orderLoop],
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 1, files: [order.value] }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...inputs.orderLoop, kind: "head-record-changed", recorded: 0, answered: 1 },
  ]);
});

it("refuses a missing landing count on a changed file even when the head fills it", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    base: {
      measured: "yes",
      placements: [{ place: { file: ledger.value, index: 0 }, record: inputs.uncountedDebt }],
    },
    records: [inputs.debtPlacement],
    totals: [{ check: LOOP_STATEMENT, landing: undefined, observed: 2, files: [order.value] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ ...inputs.orderLoop, kind: "base-count-missing" }]);
});

it("takes an untouched file's head count as its baseline when it equals what the run answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const uncountedReceipt = { ...inputs.uncountedDebt, file: receipt.value };
  const request = {
    ...inputs.measuredInput,
    base: {
      measured: "yes",
      placements: [
        inputs.debtPlacement,
        { place: { file: ledger.value, index: 1 }, record: uncountedReceipt },
      ],
    },
    records: [
      inputs.debtPlacement,
      { place: { file: ledger.value, index: 1 }, record: { ...uncountedReceipt, findings: 1 } },
      {
        place: { file: ledger.value, index: 2 },
        record: { ...inputs.debt, file: ledger.value, findings: 0 },
      },
    ],
    findings: [inputs.orderLoop, inputs.orderLoop, inputs.receiptLoop],
    measured: [inputs.orderLoop, inputs.receiptLoop, { check: LOOP_STATEMENT, file: ledger.value }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("fails an untouched file's head count that equals neither landing nor the count the record answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    records: [
      inputs.debtPlacement,
      {
        place: { file: ledger.value, index: 1 },
        record: { ...inputs.debt, file: receipt.value, findings: 3 },
      },
    ],
    findings: [inputs.orderLoop, inputs.orderLoop, inputs.receiptLoop],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...inputs.receiptLoop, kind: "head-record-changed", recorded: 3, answered: 1 },
  ]);
});

it("reports the coverage problem of an untouched head count it cannot read", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    records: [
      inputs.debtPlacement,
      {
        place: { file: ledger.value, index: 1 },
        record: { ...inputs.debt, file: receipt.value, findings: 0 },
      },
    ],
    exceptions: [{ ...inputs.receiptLoop, kind: "ignore" }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ ...inputs.receiptLoop, kind: "suppressed" }]);
});

it("judges missing and suppressed coverage only on changed files", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...inputs.measuredInput,
    findings: [],
    measured: [inputs.orderLoop],
    exceptions: [{ ...inputs.orderLoop, kind: "ignore" }],
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 0, files: [] }],
  };

  const onlyOrder = compareWithoutAllowances(request);
  const both = compareWithoutAllowances({
    ...request,
    changed: new Set([order.value, receipt.value]),
  });

  expect(onlyOrder.issues).toEqual([{ ...inputs.orderLoop, kind: "suppressed" }]);
  expect(both.issues).toEqual([
    { ...inputs.orderLoop, kind: "suppressed" },
    { ...inputs.receiptLoop, kind: "unmeasured" },
  ]);
});

it("refuses presence-only debt even with a measured zero", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const { findings: _count, ...presence } = inputs.debt;
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...inputs.measuredInput,
    base: {
      measured: "yes",
      placements: [{ ...inputs.debtPlacement, record: presence }],
    },
    records: [{ place: { file: ledger.value, index: 0 }, record: presence }],
    findings: [],
    totals: [{ check: LOOP_STATEMENT, landing: undefined, observed: 0, files: [] }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ ...inputs.orderLoop, kind: "base-count-missing" }]);
});

it("refuses stale projection coverage and partially read landing data", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...inputs.measuredInput,
    base: { measured: "partial", placements: [] },
    projection: "unmeasured",
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ kind: "base-refused" }, { kind: "projection-unmeasured" }]);
});

it("checks a finding even when the engine also marked its pair inapplicable", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...inputs.measuredInput,
    coverage: { ...inputs.scope, inapplicable: [inputs.orderLoop, inputs.receiptLoop] },
    measured: [],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ ...inputs.orderLoop, kind: "unmeasured" }]);
});

it("refuses whole-check suppression even when the file check was inapplicable", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const packageJson = createRepoPath("package.json");
  assert(packageJson.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...inputs.measuredInput,
    changed: new Set([order.value, receipt.value]),
    measured: [],
    findings: [],
    coverage: { ...inputs.scope, inapplicable: [inputs.orderLoop, inputs.receiptLoop] },
    exceptions: [
      {
        kind: "command-line-option",
        check: LOOP_STATEMENT,
        location: packageJson.value,
        script: "typecheck",
        option: "--noCheck",
        cause: { kind: "weakens-run" },
      },
    ],
    totals: [],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { ...inputs.orderLoop, kind: "suppressed" },
    { ...inputs.receiptLoop, kind: "suppressed" },
  ]);
});

it("refuses measured changes without proof of the pinned landing", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const compared = compareWithoutAllowances({
    ...inputs.measuredInput,
    touched: { measured: "yes", paths: new Set([order.value]) },
  });
  expect(compared.issues).toEqual([{ kind: "base-unavailable" }]);
});

it("names a base that shares no history with HEAD while its base is unavailable", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const compared = compareDebt({
    ...inputs.measuredInput,
    answered: createFindingCounts({ findings: inputs.measuredInput.findings }),
    touched: { measured: "no", base: { state: "without-merge-base", revision: "origin/main" } },
  });

  expect(compared).toEqual({ revision: "origin/main", issues: [{ kind: "base-unavailable" }] });
});

it("refuses an external rule set or changed settings", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const settingsFile = createRepoPath("hone.config.json");
  assert(settingsFile.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const compared = compareWithoutAllowances({
    ...inputs.measuredInput,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([settingsFile.value]),
      landingRevision: landingRevisionCommit.value,
    },
    ruleSets: [{ name: ruleSetNameOf("acme") }],
  });

  expect(compared.issues).toEqual([{ kind: "settings-changed" }, { kind: "external-checks" }]);
});

it("requires landing debt to be check-specific", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const whole: Debt = { ...inputs.debt, reach: { reaches: "whole-symptom" } };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...inputs.measuredInput,
    base: { measured: "yes", placements: [{ ...inputs.debtPlacement, record: whole }] },
    records: [],
    findings: [],
    totals: [],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { kind: "whole-symptom", file: order.value, symptom: "loop-keyword" },
  ]);
});

it("refuses ambiguous duplicate landing counts", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const duplicate = { ...inputs.debt, findings: 4 };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...inputs.measuredInput,
    base: {
      measured: "yes",
      placements: [
        inputs.debtPlacement,
        { place: { file: ledger.value, index: 1 }, record: duplicate },
      ],
    },
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([{ kind: "base-refused" }]);
});

it("passes a head count of 2 against a landing of 3 when the record answers 2 of the 3 findings, with the check's total of 3 held at its landing of 3", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const inputs = createComparisonInputs({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const landing = {
    place: { file: ledger.value, index: 0 },
    record: { ...inputs.debt, findings: 3 },
  };
  const head = { place: { file: ledger.value, index: 0 }, record: { ...inputs.debt, findings: 2 } };

  const compared = compareDebt({
    ...inputs.measuredInput,
    base: { measured: "yes", placements: [landing] },
    records: [head],
    findings: [inputs.orderLoop, inputs.orderLoop, inputs.orderLoop],
    answered: createFindingCounts({ findings: [inputs.orderLoop, inputs.orderLoop] }),
    totals: [{ check: LOOP_STATEMENT, landing: 3, observed: 3, files: [order.value] }],
  });

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});
