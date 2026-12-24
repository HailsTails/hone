import { assert, expect, it } from "vitest";

import type { Commit } from "../../repository/commit-types.ts";
import { createCommit } from "../../repository/commit.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import type { BoundCheckMeasurement } from "../../runner/check-observations.ts";
import type { Debt, Deviation } from "../hone-records/hone-record.ts";
import { compareDebt } from "./debt-comparison.ts";
import { createFindingCounts } from "./finding-counts.ts";

const ORDER = "src/order.ts";
const RECEIPT = "src/receipt.ts";
const LEDGER = "hone-records/debt/loop-keyword.json";
const LOOP_STATEMENT: BoundCheckMeasurement["check"] = "loop-keyword#loop-statement";
const HONE_LOOP_CHECK = { check: LOOP_STATEMENT, ruleSet: "hone" } as const;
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

const createMeasuredInput = (request: {
  readonly order: RepoPath;
  readonly receipt: RepoPath;
  readonly ledger: RepoPath;
  readonly landing: Commit;
}): Parameters<typeof compareWithoutAllowances>[0] => {
  const orderLoop = { ...HONE_LOOP_CHECK, file: request.order };
  const receiptLoop = { ...HONE_LOOP_CHECK, file: request.receipt };
  const uncountedDebt: Debt = { ...UNCOUNTED_DEBT, file: request.order };
  const debt: Debt = { ...uncountedDebt, findings: 2 };
  const debtPlacement = { place: { file: request.ledger, index: 0 }, record: debt };
  const scope = {
    kind: "scoped",
    pairs: [orderLoop, receiptLoop],
    inapplicable: [],
  } satisfies Parameters<typeof compareDebt>[0]["coverage"];
  return {
    base: { measured: "yes", placements: [debtPlacement] },
    records: [debtPlacement],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([request.order]),
      landingRevision: request.landing,
    },
    changed: new Set([request.order]),
    renamed: new Map(),
    checks: [LOOP_STATEMENT],
    coverage: scope,
    findings: [orderLoop, orderLoop],
    measured: [orderLoop, receiptLoop],
    exceptions: [],
    landing: [],
    baselined: [],
    projection: "current",
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 2, files: [request.order] }],
  };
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const linesShifted = { ...orderLoop, anchor: { line: 20, column: 0 } };
  const request = { ...measuredInput, findings: [orderLoop, linesShifted] };

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("leaves a record that is not debt out of the comparison, at landing and at head", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const deviation: Deviation = {
    kind: "deviation",
    recipe: { ruleSet: "hone", name: "loop-keyword" },
    file: order.value,
    reasonFails: "a",
    evidence: "b",
    ruleHolds: "c",
  };
  const placedDeviation = { place: { file: ledger.value, index: 1 }, record: deviation };
  const request = {
    ...measuredInput,
    base: { measured: "yes", placements: [...measuredInput.records, placedDeviation] },
    records: [...measuredInput.records, placedDeviation],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    changed: new Set([order.value, receipt.value]),
    findings: [orderLoop, receiptLoop, orderLoop],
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...debt, findings: 1 } },
      {
        place: { file: ledger.value, index: 1 },
        record: { ...debt, file: receipt.value, findings: 1 },
      },
    ],
    changed: new Set([order.value, receipt.value]),
    findings: [orderLoop, receiptLoop],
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
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...debt, file: receipt.value } },
    ],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([order.value, receipt.value]),
    findings: [receiptLoop, receiptLoop],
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
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...debt, file: receipt.value } },
    ],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([receipt.value]),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([order.value, receipt.value]),
    renamed: new Map([[receipt.value, { basePath: order.value, content: "edited" }]]),
    findings: [receiptLoop],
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const debtPlacement = { place: { file: ledger.value, index: 0 }, record: debt };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    base: {
      measured: "yes",
      placements: [{ ...debtPlacement, record: { ...debt, findings: 5 } }],
    },
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...debt, findings: 2 } },
      {
        place: { file: ledger.value, index: 1 },
        record: { ...debt, file: receipt.value, findings: 3 },
      },
    ],
    changed: new Set([order.value, receipt.value]),
    findings: [orderLoop, orderLoop, receiptLoop, receiptLoop],
    totals: [
      { check: LOOP_STATEMENT, landing: 5, observed: 4, files: [order.value, receipt.value] },
    ],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      check: LOOP_STATEMENT,
      file: receipt.value,
      kind: "head-record-changed",
      recorded: 3,
      answered: 2,
    },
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const debtPlacement = { place: { file: ledger.value, index: 0 }, record: debt };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    base: {
      measured: "yes",
      placements: [{ ...debtPlacement, record: { ...debt, findings: 5 } }],
    },
    records: [
      { place: { file: ledger.value, index: 0 }, record: { ...debt, findings: 2 } },
      {
        place: { file: ledger.value, index: 1 },
        record: { ...debt, file: receipt.value, findings: 2 },
      },
    ],
    changed: new Set([order.value, receipt.value]),
    findings: [orderLoop, orderLoop, receiptLoop, receiptLoop],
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    records: [{ place: { file: ledger.value, index: 0 }, record: { ...debt, findings: 3 } }],
    findings: [orderLoop, orderLoop, orderLoop],
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 3, files: [order.value] }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      check: LOOP_STATEMENT,
      file: order.value,
      kind: "head-record-changed",
      recorded: 3,
      answered: 3,
    },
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
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    records: [{ place: { file: ledger.value, index: 0 }, record: { ...debt, findings: 10 } }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      check: LOOP_STATEMENT,
      file: order.value,
      kind: "head-record-changed",
      recorded: 10,
      answered: 2,
    },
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
    const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
    const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
    const measuredInput = createMeasuredInput({
      landing: landingRevisionCommit.value,
      order: order.value,
      receipt: receipt.value,
      ledger: ledger.value,
    });
    const request = {
      ...measuredInput,
      records: [{ place: { file: ledger.value, index: 0 }, record: { ...debt, findings } }],
      findings: [orderLoop],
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const uncountedDebt: Debt = { ...UNCOUNTED_DEBT, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    records: [{ place: { file: ledger.value, index: 0 }, record: uncountedDebt }],
    findings: [orderLoop],
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 1, files: [order.value] }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      check: LOOP_STATEMENT,
      file: order.value,
      kind: "head-record-changed",
      recorded: undefined,
      answered: 1,
    },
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    records: [{ place: { file: ledger.value, index: 0 }, record: { ...debt, findings: 0 } }],
    findings: [orderLoop],
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 1, files: [order.value] }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      check: LOOP_STATEMENT,
      file: order.value,
      kind: "head-record-changed",
      recorded: 0,
      answered: 1,
    },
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
  const uncountedDebt: Debt = { ...UNCOUNTED_DEBT, file: order.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const debtPlacement = { place: { file: ledger.value, index: 0 }, record: debt };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    base: {
      measured: "yes",
      placements: [{ place: { file: ledger.value, index: 0 }, record: uncountedDebt }],
    },
    records: [debtPlacement],
    totals: [{ check: LOOP_STATEMENT, landing: undefined, observed: 2, files: [order.value] }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { check: LOOP_STATEMENT, file: order.value, kind: "base-count-missing" },
  ]);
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const uncountedDebt: Debt = { ...UNCOUNTED_DEBT, file: order.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const debtPlacement = { place: { file: ledger.value, index: 0 }, record: debt };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const uncountedReceipt = { ...uncountedDebt, file: receipt.value };
  const request = {
    ...measuredInput,
    base: {
      measured: "yes",
      placements: [
        debtPlacement,
        { place: { file: ledger.value, index: 1 }, record: uncountedReceipt },
      ],
    },
    records: [
      debtPlacement,
      { place: { file: ledger.value, index: 1 }, record: { ...uncountedReceipt, findings: 1 } },
      {
        place: { file: ledger.value, index: 2 },
        record: { ...debt, file: ledger.value, findings: 0 },
      },
    ],
    findings: [orderLoop, orderLoop, receiptLoop],
    measured: [
      orderLoop,
      receiptLoop,
      { check: LOOP_STATEMENT, file: ledger.value, ruleSet: "hone" },
    ],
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const debtPlacement = { place: { file: ledger.value, index: 0 }, record: debt };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    records: [
      debtPlacement,
      {
        place: { file: ledger.value, index: 1 },
        record: { ...debt, file: receipt.value, findings: 3 },
      },
    ],
    findings: [orderLoop, orderLoop, receiptLoop],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      check: LOOP_STATEMENT,
      file: receipt.value,
      kind: "head-record-changed",
      recorded: 3,
      answered: 1,
    },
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
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const debtPlacement = { place: { file: ledger.value, index: 0 }, record: debt };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    records: [
      debtPlacement,
      {
        place: { file: ledger.value, index: 1 },
        record: { ...debt, file: receipt.value, findings: 0 },
      },
    ],
    exceptions: [{ ...receiptLoop, kind: "ignore" }],
  } satisfies Parameters<typeof compareWithoutAllowances>[0];

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { check: LOOP_STATEMENT, file: receipt.value, kind: "suppressed" },
  ]);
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    findings: [],
    measured: [orderLoop],
    exceptions: [{ ...orderLoop, kind: "ignore" }],
    totals: [{ check: LOOP_STATEMENT, landing: 2, observed: 0, files: [] }],
  };

  const onlyOrder = compareWithoutAllowances(request);

  const both = compareWithoutAllowances({
    ...request,
    changed: new Set([order.value, receipt.value]),
  });

  expect(onlyOrder.issues).toEqual([
    { check: LOOP_STATEMENT, file: order.value, kind: "suppressed" },
  ]);
  expect(both.issues).toEqual([
    { check: LOOP_STATEMENT, file: order.value, kind: "suppressed" },
    { check: LOOP_STATEMENT, file: receipt.value, kind: "unmeasured" },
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
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const debtPlacement = { place: { file: ledger.value, index: 0 }, record: debt };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const { findings: _count, ...presence } = debt;
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: {
      measured: "yes",
      placements: [{ ...debtPlacement, record: presence }],
    },
    records: [{ place: { file: ledger.value, index: 0 }, record: presence }],
    findings: [],
    totals: [{ check: LOOP_STATEMENT, landing: undefined, observed: 0, files: [] }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { check: LOOP_STATEMENT, file: order.value, kind: "base-count-missing" },
  ]);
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
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const scope = {
    kind: "scoped",
    pairs: [orderLoop, receiptLoop],
    inapplicable: [],
  } satisfies Parameters<typeof compareDebt>[0]["coverage"];
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request = {
    ...measuredInput,
    coverage: { ...scope, inapplicable: [orderLoop, receiptLoop] },
    measured: [],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    { check: LOOP_STATEMENT, file: order.value, kind: "unmeasured" },
  ]);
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const scope = {
    kind: "scoped",
    pairs: [orderLoop, receiptLoop],
    inapplicable: [],
  } satisfies Parameters<typeof compareDebt>[0]["coverage"];
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    changed: new Set([order.value, receipt.value]),
    measured: [],
    findings: [],
    coverage: { ...scope, inapplicable: [orderLoop, receiptLoop] },
    exceptions: [
      {
        kind: "command-line-option",
        ruleSet: "hone",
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
    { check: LOOP_STATEMENT, file: order.value, kind: "suppressed" },
    { check: LOOP_STATEMENT, file: receipt.value, kind: "suppressed" },
  ]);
});

it("names the team check when a command-line option suppresses it", () => {
  const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landing.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const manifest = createRepoPath("package.json");
  assert(manifest.outcome === "ok");
  const name = createRuleSetName("acme");
  assert(name.outcome === "ok");
  const ruleSet = { name: name.value };
  const pair = { check: LOOP_STATEMENT, file: order.value, ruleSet };
  const measuredInput = createMeasuredInput({
    landing: landing.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });

  const compared = compareWithoutAllowances({
    ...measuredInput,
    base: { measured: "yes", placements: [] },
    records: [],
    findings: [],
    measured: [],
    coverage: { kind: "scoped", pairs: [pair], inapplicable: [pair] },
    exceptions: [
      {
        kind: "command-line-option",
        ruleSet,
        check: LOOP_STATEMENT,
        location: manifest.value,
        script: "typecheck",
        option: "--noCheck",
        cause: { kind: "weakens-run" },
      },
    ],
    totals: [],
  });

  expect(compared.issues).toEqual([
    { check: "acme/loop-keyword#loop-statement", file: order.value, kind: "suppressed" },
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
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });

  const compared = compareWithoutAllowances({
    ...measuredInput,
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
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });

  const compared = compareDebt({
    ...measuredInput,
    answered: createFindingCounts({ findings: measuredInput.findings }),
    touched: { measured: "no", base: { state: "without-merge-base", revision: "origin/main" } },
  });

  expect(compared).toEqual({ revision: "origin/main", issues: [{ kind: "base-unavailable" }] });
});

it("names a team check by its full address when coverage is missing", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });

  const name = createRuleSetName("acme");
  assert(name.outcome === "ok");

  const compared = compareWithoutAllowances({
    ...measuredInput,
    base: { measured: "yes", placements: [] },
    records: [],
    findings: [],
    measured: [],
    coverage: {
      kind: "scoped",
      pairs: [{ check: LOOP_STATEMENT, file: order.value, ruleSet: { name: name.value } }],
      inapplicable: [],
    },
  });

  expect(compared.issues).toEqual([
    { kind: "unmeasured", check: "acme/loop-keyword#loop-statement", file: order.value },
  ]);
});

it("passes the change that switches no-new-findings on in hone.config.json and writes the counts of debt on files it does not touch", () => {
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const uncounted: Debt = { ...UNCOUNTED_DEBT, file: order.value };
  const counted: Debt = { ...uncounted, findings: 2 };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: {
      measured: "yes",
      placements: [{ place: { file: ledger.value, index: 0 }, record: uncounted }],
    },
    records: [{ place: { file: ledger.value, index: 0 }, record: counted }],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([settingsFile.value, ledger.value]),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([settingsFile.value, ledger.value]),
    findings: [orderLoop, orderLoop],
    totals: [],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("passes a change that selects a check in hone.config.json and records its counted debt on files it does not touch", () => {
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const recorded: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: { measured: "yes", placements: [] },
    records: [{ place: { file: ledger.value, index: 0 }, record: recorded }],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([settingsFile.value, ledger.value]),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([settingsFile.value, ledger.value]),
    findings: [orderLoop, orderLoop],
    totals: [],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

it("fails a hone.config.json change whose debt count on a file it does not touch differs from what the record answers", () => {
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const recorded: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 5 };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: { measured: "yes", placements: [] },
    records: [{ place: { file: ledger.value, index: 0 }, record: recorded }],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([settingsFile.value, ledger.value]),
      landingRevision: landingRevisionCommit.value,
    },
    changed: new Set([settingsFile.value, ledger.value]),
    findings: [orderLoop, orderLoop],
    totals: [],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      kind: "head-record-changed",
      check: LOOP_STATEMENT,
      file: order.value,
      recorded: 5,
      answered: 2,
    },
  ]);
});

it("names Hone and team whole-symptom landing debt on a touched file", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const teamLedger = createRepoPath("hone-records/acme/debt/loop-keyword.json");
  assert(teamLedger.outcome === "ok");
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const whole: Debt = { ...UNCOUNTED_DEBT, file: order.value, reach: { reaches: "whole-symptom" } };
  const name = createRuleSetName("acme");
  assert(name.outcome === "ok");
  const teamWhole: Debt = {
    ...whole,
    symptom: { ruleSet: { name: name.value }, name: "loop-keyword" },
  };
  const placements = [
    { place: { file: ledger.value, index: 0 }, record: whole },
    { place: { file: teamLedger.value, index: 0 }, record: teamWhole },
  ];
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: { measured: "yes", placements },
    records: placements,
    findings: [],
    totals: [],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      kind: "whole-symptom",
      file: order.value,
      symptom: "loop-keyword",
      held: "on-a-touched-file",
    },
    {
      kind: "whole-symptom",
      file: order.value,
      symptom: "acme/loop-keyword",
      held: "on-a-touched-file",
    },
  ]);
});

it("passes whole-symptom landing debt left unchanged on a file the change does not touch", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const whole: Debt = {
    ...UNCOUNTED_DEBT,
    file: receipt.value,
    reach: { reaches: "whole-symptom" },
  };
  const wholePlacement = { place: { file: ledger.value, index: 1 }, record: whole };
  const countedDebt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const counted = { place: { file: ledger.value, index: 0 }, record: countedDebt };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: { measured: "yes", placements: [counted, wholePlacement] },
    records: [counted, wholePlacement],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([]);
});

it("fails whole-symptom debt added since landing on a file the change does not touch", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const whole: Debt = {
    ...UNCOUNTED_DEBT,
    file: receipt.value,
    reach: { reaches: "whole-symptom" },
  };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    records: [...measuredInput.records, { place: { file: ledger.value, index: 1 }, record: whole }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      kind: "whole-symptom",
      file: receipt.value,
      symptom: "loop-keyword",
      held: "added-or-changed",
    },
  ]);
});

it("fails whole-symptom landing debt on a file the change renamed and edited, under its landing path", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const whole: Debt = {
    ...UNCOUNTED_DEBT,
    file: ledger.value,
    reach: { reaches: "whole-symptom" },
  };
  const place = { file: ledger.value, index: 1 };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: { measured: "yes", placements: [...measuredInput.records, { place, record: whole }] },
    records: [...measuredInput.records, { place, record: { ...whole, file: receipt.value } }],
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([order.value, receipt.value]),
      landingRevision: landingRevisionCommit.value,
    },
    renamed: new Map([[receipt.value, { basePath: ledger.value, content: "edited" }]]),
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      kind: "whole-symptom",
      file: ledger.value,
      symptom: "loop-keyword",
      held: "on-a-touched-file",
    },
  ]);
});

it("passes whole-symptom landing debt that follows a rename the change made without touching the file", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const whole: Debt = {
    ...UNCOUNTED_DEBT,
    file: ledger.value,
    reach: { reaches: "whole-symptom" },
  };
  const place = { file: ledger.value, index: 1 };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: { measured: "yes", placements: [...measuredInput.records, { place, record: whole }] },
    records: [...measuredInput.records, { place, record: { ...whole, file: receipt.value } }],
    renamed: new Map([[receipt.value, { basePath: ledger.value, content: "unchanged" }]]),
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([]);
});

it("fails whole-symptom debt whose findings count changed since landing on a file the change does not touch", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const whole: Debt = {
    ...UNCOUNTED_DEBT,
    file: receipt.value,
    reach: { reaches: "whole-symptom" },
  };
  const place = { file: ledger.value, index: 1 };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: { measured: "yes", placements: [...measuredInput.records, { place, record: whole }] },
    records: [...measuredInput.records, { place, record: { ...whole, findings: 3 } }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      kind: "whole-symptom",
      file: receipt.value,
      symptom: "loop-keyword",
      held: "added-or-changed",
    },
  ]);
});

it("fails whole-symptom debt whose symptom changed since landing on a file the change does not touch", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const whole: Debt = {
    ...UNCOUNTED_DEBT,
    file: receipt.value,
    reach: { reaches: "whole-symptom" },
  };
  const place = { file: ledger.value, index: 1 };
  const claimed: Debt = { ...whole, symptom: { ruleSet: "hone", name: "claimed-type" } };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: { measured: "yes", placements: [...measuredInput.records, { place, record: whole }] },
    records: [...measuredInput.records, { place, record: claimed }],
  };

  const compared = compareWithoutAllowances(request);

  expect(compared.issues).toEqual([
    {
      kind: "whole-symptom",
      file: receipt.value,
      symptom: "claimed-type",
      held: "added-or-changed",
    },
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
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const debtPlacement = { place: { file: ledger.value, index: 0 }, record: debt };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const duplicate = { ...debt, findings: 4 };
  const request: Parameters<typeof compareWithoutAllowances>[0] = {
    ...measuredInput,
    base: {
      measured: "yes",
      placements: [debtPlacement, { place: { file: ledger.value, index: 1 }, record: duplicate }],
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
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const debt: Debt = { ...UNCOUNTED_DEBT, file: order.value, findings: 2 };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const landing = {
    place: { file: ledger.value, index: 0 },
    record: { ...debt, findings: 3 },
  };
  const head = { place: { file: ledger.value, index: 0 }, record: { ...debt, findings: 2 } };

  const compared = compareDebt({
    ...measuredInput,
    base: { measured: "yes", placements: [landing] },
    records: [head],
    findings: [orderLoop, orderLoop, orderLoop],
    answered: createFindingCounts({ findings: [orderLoop, orderLoop] }),
    totals: [{ check: LOOP_STATEMENT, landing: 3, observed: 3, files: [order.value] }],
  });

  expect(compared).toEqual({ revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0", issues: [] });
});

const ORDER_LOOP = { check: LOOP_STATEMENT, file: ORDER } as const;

const RECEIPT_LOOP = { check: LOOP_STATEMENT, file: RECEIPT } as const;

const createHeadCountRecords = (request: {
  readonly ledger: RepoPath;
  readonly file: RepoPath;
  readonly landing: number;
  readonly head: number;
}) => {
  const atLanding = {
    place: { file: request.ledger, index: 0 },
    record: { ...UNCOUNTED_DEBT, file: request.file, findings: request.landing },
  };
  return {
    base: { measured: "yes", placements: [atLanding] },
    records: [{ ...atLanding, record: { ...atLanding.record, findings: request.head } }],
  } as const;
};

it.each([
  { extent: "lines", issues: [] },
  {
    extent: "to-end-of-file",
    issues: [
      {
        ...ORDER_LOOP,
        kind: "file-wide-directive",
        landing: "not-file-wide",
      },
    ],
  },
] as const)(
  "measures a changed file beside an inline exception reaching $extent, failing only one that reaches the end of the file",
  ({ extent, issues }) => {
    const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingRevisionCommit.outcome === "ok");
    const order = createRepoPath(ORDER);
    assert(order.outcome === "ok");
    const receipt = createRepoPath(RECEIPT);
    assert(receipt.outcome === "ok");
    const ledger = createRepoPath(LEDGER);
    assert(ledger.outcome === "ok");
    const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
    const measuredInput = createMeasuredInput({
      landing: landingRevisionCommit.value,
      order: order.value,
      receipt: receipt.value,
      ledger: ledger.value,
    });
    const directive = {
      ...orderLoop,
      kind: "inline-disable",
      line: 1,
      text: "// @ts-expect-error legacy shape",
      reach: "one-check",
      extent,
    } as const;

    const compared = compareWithoutAllowances({ ...measuredInput, exceptions: [directive] });

    expect(compared.issues).toEqual(issues);
  },
);

it("passes a count of 2 raised to 3 on src/receipt.ts answering 3 only where the change leaves the file untouched and the raise is to what the record answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: receipt.value,
    landing: 2,
    head: 3,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    findings: [receiptLoop, receiptLoop],
    totals: [],
    answered: createFindingCounts({ findings: [receiptLoop, receiptLoop, receiptLoop] }),
  });

  expect(compared.issues).toEqual([]);
});

it("passes a count of 1 raised to 4 on src/receipt.ts answering 4 only where the change leaves the file untouched and the raise is to what the record answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: receipt.value,
    landing: 1,
    head: 4,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    findings: [receiptLoop, receiptLoop],
    totals: [],
    answered: createFindingCounts({
      findings: [receiptLoop, receiptLoop, receiptLoop, receiptLoop],
    }),
  });

  expect(compared.issues).toEqual([]);
});

it("passes a count of 2 raised to 4 on src/receipt.ts answering 3 only where the change leaves the file untouched and the raise is to what the record answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: receipt.value,
    landing: 2,
    head: 4,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    findings: [receiptLoop, receiptLoop],
    totals: [],
    answered: createFindingCounts({ findings: [receiptLoop, receiptLoop, receiptLoop] }),
  });

  expect(compared.issues).toEqual([
    { ...RECEIPT_LOOP, kind: "head-record-changed", recorded: 4, answered: 3 },
  ]);
});

it("passes a count of 2 raised to 3 on src/order.ts answering 3 only where the change leaves the file untouched and the raise is to what the record answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 3,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    findings: [orderLoop, orderLoop],
    totals: [],
    answered: createFindingCounts({ findings: [orderLoop, orderLoop, orderLoop] }),
  });

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "head-record-changed", recorded: 3, answered: 3 },
  ]);
});

it("accepts a team count raise on an untouched file and names the same raise on a touched file", () => {
  const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landing.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath("hone-records/acme/debt/loop-keyword.json");
  assert(ledger.outcome === "ok");
  const name = createRuleSetName("acme");
  assert(name.outcome === "ok");
  const ruleSet = { name: name.value };
  const symptom = { name: "loop-keyword", ruleSet };
  const orderLoop = { check: LOOP_STATEMENT, file: order.value, ruleSet };
  const receiptLoop = { check: LOOP_STATEMENT, file: receipt.value, ruleSet };
  const debt: Debt = {
    ...UNCOUNTED_DEBT,
    symptom,
    reach: { reaches: "one-check", check: { name: "loop-statement", symptom } },
    file: order.value,
    findings: 1,
  };
  const touched = { place: { file: ledger.value, index: 0 }, record: debt };
  const untouched = {
    place: { file: ledger.value, index: 1 },
    record: { ...debt, file: receipt.value },
  };
  const input = createMeasuredInput({
    landing: landing.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });

  const compared = compareWithoutAllowances({
    ...input,
    base: { measured: "yes", placements: [touched, untouched] },
    records: [
      { ...touched, record: { ...touched.record, findings: 2 } },
      { ...untouched, record: { ...untouched.record, findings: 2 } },
    ],
    coverage: { kind: "scoped", pairs: [orderLoop, receiptLoop], inapplicable: [] },
    measured: [orderLoop, receiptLoop],
    findings: [orderLoop, orderLoop, receiptLoop, receiptLoop],
    totals: [],
  });

  expect(compared.issues).toEqual([
    {
      kind: "head-record-changed",
      check: "acme/loop-keyword#loop-statement",
      file: order.value,
      recorded: 2,
      answered: 2,
    },
  ]);
});

const LINE_SCOPED = {
  kind: "inline-disable",
  line: 4,
  text: "// line-scoped directive",
  reach: "one-check",
  extent: "lines",
} as const;

const FILE_WIDE = { ...LINE_SCOPED, line: 1, extent: "to-end-of-file" } as const;

it("compares a pair landing counted at 2 with a baselined pair counted at what the run answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 5,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...orderLoop, ...LINE_SCOPED }],
    landing: [{ ...orderLoop, landing: "file-wide" }],
    baselined: [orderLoop],
    totals: [],
    answered: createFindingCounts({
      findings: [orderLoop, orderLoop, orderLoop, orderLoop, orderLoop],
    }),
  });

  expect(compared.issues).toEqual([]);
});

it("compares a pair landing counted at 2 with a baselined pair still counted at the landing while the run answers more", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 2,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...orderLoop, ...LINE_SCOPED }],
    landing: [{ ...orderLoop, landing: "file-wide" }],
    baselined: [orderLoop],
    totals: [],
    answered: createFindingCounts({
      findings: [orderLoop, orderLoop, orderLoop, orderLoop, orderLoop],
    }),
  });

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "baselined-under-counted", recorded: 2, answered: 5 },
  ]);
});

it("compares a pair landing counted at 2 with a baselined pair counted above the landing and below what the run answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 3,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...orderLoop, ...LINE_SCOPED }],
    landing: [{ ...orderLoop, landing: "file-wide" }],
    baselined: [orderLoop],
    totals: [],
    answered: createFindingCounts({
      findings: [orderLoop, orderLoop, orderLoop, orderLoop, orderLoop],
    }),
  });

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "baselined-under-counted", recorded: 3, answered: 5 },
  ]);
});

it("compares a pair landing counted at 2 with a baselined pair counted above what the run answers", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 7,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...orderLoop, ...LINE_SCOPED }],
    landing: [{ ...orderLoop, landing: "file-wide" }],
    baselined: [orderLoop],
    totals: [],
    answered: createFindingCounts({
      findings: [orderLoop, orderLoop, orderLoop, orderLoop, orderLoop],
    }),
  });

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "head-record-changed", recorded: 7, answered: 5 },
  ]);
});

it("compares a pair landing counted at 2 with a baselined pair still counted at the landing while the run answers fewer", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 2,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...orderLoop, ...LINE_SCOPED }],
    landing: [{ ...orderLoop, landing: "file-wide" }],
    baselined: [orderLoop],
    totals: [],
    answered: createFindingCounts({ findings: [orderLoop] }),
  });

  expect(compared.issues).toEqual([]);
});

it("compares a pair landing counted at 2 with a file-wide directive at both", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 5,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...orderLoop, ...FILE_WIDE }],
    landing: [{ ...orderLoop, landing: "file-wide" }],
    baselined: [],
    totals: [],
    answered: createFindingCounts({
      findings: [orderLoop, orderLoop, orderLoop, orderLoop, orderLoop],
    }),
  });

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "file-wide-directive", landing: "file-wide" },
  ]);
});

it("compares a pair landing counted at 2 with a file-wide directive the change added", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 5,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...orderLoop, ...FILE_WIDE }],
    landing: [],
    baselined: [],
    totals: [],
    answered: createFindingCounts({
      findings: [orderLoop, orderLoop, orderLoop, orderLoop, orderLoop],
    }),
  });

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "file-wide-directive", landing: "not-file-wide" },
  ]);
});

it("compares a pair landing counted at 2 with a file-wide directive over a landing text that could not be read", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 5,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...orderLoop, ...FILE_WIDE }],
    landing: [{ ...orderLoop, landing: "unread" }],
    baselined: [],
    totals: [],
    answered: createFindingCounts({
      findings: [orderLoop, orderLoop, orderLoop, orderLoop, orderLoop],
    }),
  });

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "file-wide-directive", landing: "unread" },
  ]);
});

it("compares a pair landing counted at 2 with no file-wide directive at landing", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 5,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...orderLoop, ...LINE_SCOPED }],
    landing: [],
    baselined: [],
    totals: [],
    answered: createFindingCounts({
      findings: [orderLoop, orderLoop, orderLoop, orderLoop, orderLoop],
    }),
  });

  expect(compared.issues).toEqual([
    { ...ORDER_LOOP, kind: "head-record-changed", recorded: 5, answered: 5 },
  ]);
});

it("compares a pair landing counted at 2 with a landing text that could not be read", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const orderLoop = { ...HONE_LOOP_CHECK, file: order.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: order.value,
    landing: 2,
    head: 5,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...orderLoop, ...LINE_SCOPED }],
    landing: [{ ...orderLoop, landing: "unread" }],
    baselined: [],
    totals: [],
    answered: createFindingCounts({
      findings: [orderLoop, orderLoop, orderLoop, orderLoop, orderLoop],
    }),
  });

  expect(compared.issues).toEqual([{ ...ORDER_LOOP, kind: "suppressed" }]);
});

it("fails a changed count on an untouched file whose inline exception reaches its end, naming its landing as not file-wide", () => {
  const landingRevisionCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingRevisionCommit.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const receiptLoop = { ...HONE_LOOP_CHECK, file: receipt.value };
  const measuredInput = createMeasuredInput({
    landing: landingRevisionCommit.value,
    order: order.value,
    receipt: receipt.value,
    ledger: ledger.value,
  });
  const records = createHeadCountRecords({
    ledger: ledger.value,
    file: receipt.value,
    landing: 2,
    head: 3,
  });

  const compared = compareDebt({
    ...measuredInput,
    ...records,
    exceptions: [{ ...receiptLoop, ...FILE_WIDE }],
    findings: [],
    totals: [],
    answered: createFindingCounts({ findings: [receiptLoop, receiptLoop, receiptLoop] }),
  });

  expect(compared.issues).toEqual([
    {
      ...RECEIPT_LOOP,
      kind: "file-wide-directive",
      landing: "not-file-wide",
    },
  ]);
});
