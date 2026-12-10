import { assert, expect, it } from "vitest";

import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import {
  type CheckTotal,
  createCheckTotals,
  mapDebtToCountedPlace,
  mapTotalsToIncreased,
  mapTotalToStanding,
  type TotalStanding,
} from "./check-totals.ts";

const ORDER = "src/order.ts";
const RECEIPT = "src/receipt.ts";
const LEDGER = "src/ledger.ts";
const LOOP: CheckAddressText = "loop-keyword#loop-statement";
const LOOP_DEBT = {
  kind: "debt",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  reach: {
    reaches: "one-check",
    check: { name: "loop-statement", symptom: { ruleSet: "hone", name: "loop-keyword" } },
  },
  holding: { held: "stated" },
  findings: 3,
} satisfies Omit<Debt, "file">;

it("sums one check's landing counts and findings across the changed paths", () => {
  const ledger = createRepoPath(LEDGER);
  assert(ledger.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");

  const request: Parameters<typeof createCheckTotals>[0] = {
    landing: [
      { ...LOOP_DEBT, file: order.value },
      { ...LOOP_DEBT, file: ledger.value, findings: 2 },
    ],
    observed: [
      { ruleSet: "hone", check: LOOP, file: receipt.value },
      { ruleSet: "hone", check: LOOP, file: order.value },
      { ruleSet: "hone", check: LOOP, file: receipt.value },
      { ruleSet: "hone", check: LOOP, file: ledger.value },
    ],
    changed: new Set([order.value, receipt.value]),
    baselined: [],
  };

  const totals = createCheckTotals(request);

  expect(totals).toEqual([
    { check: LOOP, landing: 3, observed: 3, files: [order.value, receipt.value] },
  ]);
});

it("compares same-named team and Hone checks against their own landing counts", () => {
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const team = { name: ruleSetNameOf("acme") };
  const teamSymptom = { ruleSet: team, name: "loop-keyword" };
  const request: Parameters<typeof createCheckTotals>[0] = {
    landing: [
      { ...LOOP_DEBT, file: order.value, findings: 2 },
      {
        ...LOOP_DEBT,
        symptom: teamSymptom,
        reach: {
          reaches: "one-check",
          check: { name: "loop-statement", symptom: teamSymptom },
        },
        file: order.value,
        findings: 1,
      },
    ],
    observed: [
      { ruleSet: "hone", check: LOOP, file: order.value },
      { ruleSet: team, check: LOOP, file: order.value },
      { ruleSet: team, check: LOOP, file: order.value },
    ],
    changed: new Set([order.value]),
    baselined: [],
  };

  const totals = createCheckTotals(request);

  expect(totals).toEqual([
    { check: "acme/loop-keyword#loop-statement", landing: 1, observed: 2, files: [order.value] },
    { check: LOOP, landing: 2, observed: 1, files: [order.value] },
  ]);
});

it("leaves a baselined pair out of both sides of its check's total", () => {
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const request: Parameters<typeof createCheckTotals>[0] = {
    landing: [
      { ...LOOP_DEBT, file: order.value, findings: 1 },
      { ...LOOP_DEBT, file: receipt.value, findings: 2 },
    ],
    observed: [
      { ruleSet: "hone", check: LOOP, file: order.value },
      { ruleSet: "hone", check: LOOP, file: order.value },
      { ruleSet: "hone", check: LOOP, file: order.value },
      { ruleSet: "hone", check: LOOP, file: receipt.value },
    ],
    changed: new Set([order.value, receipt.value]),
    baselined: [{ ruleSet: "hone", check: LOOP, file: order.value }],
  };

  const totals = createCheckTotals(request);

  expect(totals).toEqual([{ check: LOOP, landing: 2, observed: 1, files: [receipt.value] }]);
});

it("leaves the landing total unknown when a changed path's landing count is missing", () => {
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");

  const { findings: _count, ...uncounted } = { ...LOOP_DEBT, file: order.value };
  const request: Parameters<typeof createCheckTotals>[0] = {
    landing: [uncounted, { ...LOOP_DEBT, file: receipt.value }],
    observed: [],
    changed: new Set([order.value, receipt.value]),
    baselined: [],
  };

  const totals = createCheckTotals(request);

  expect(totals).toEqual([{ check: LOOP, landing: undefined, observed: 0, files: [] }]);
});

it("gives a check found only at head a landing total of zero and skips whole-symptom debt", () => {
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");

  const whole: Debt = { ...LOOP_DEBT, file: order.value, reach: { reaches: "whole-symptom" } };
  const request: Parameters<typeof createCheckTotals>[0] = {
    landing: [whole],
    observed: [{ ruleSet: "hone", check: "line-count#file-lines", file: order.value }],
    changed: new Set([order.value]),
    baselined: [],
  };

  const totals = createCheckTotals(request);

  expect(totals).toEqual([
    { check: "line-count#file-lines", landing: 0, observed: 1, files: [order.value] },
  ]);
});

it.each<{
  readonly name: string;
  readonly total: Pick<CheckTotal, "landing" | "observed">;
  readonly expected: TotalStanding;
}>([
  { name: "at landing", total: { landing: 2, observed: 2 }, expected: { standing: "within" } },
  { name: "below landing", total: { landing: 2, observed: 1 }, expected: { standing: "within" } },
  {
    name: "above landing",
    total: { landing: 2, observed: 3 },
    expected: { standing: "increased", landing: 2 },
  },
  {
    name: "against an unknown landing",
    total: { landing: undefined, observed: 0 },
    expected: { standing: "unknown" },
  },
])("judges a total $name", ({ total, expected }) => {
  const standing = mapTotalToStanding(total);

  expect(standing).toEqual(expected);
});

it("keeps only the totals above their landing, with the landing as the ceiling", () => {
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const receipt = createRepoPath(RECEIPT);
  assert(receipt.outcome === "ok");
  const files = [order.value, receipt.value];
  const totals: readonly CheckTotal[] = [
    { check: LOOP, landing: 2, observed: 3, files },
    { check: "loop-keyword#for-each", landing: 2, observed: 2, files: [order.value] },
    { check: "loop-keyword#while", landing: undefined, observed: 4, files: [order.value] },
  ];

  const increased = mapTotalsToIncreased(totals);

  expect(increased).toEqual([{ check: LOOP, files, ceiling: 2, observed: 3 }]);
});

it("carries the debt's count and the inline exceptions it says that count holds onto its counted place", () => {
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const debt: Debt = { ...LOOP_DEBT, file: order.value, held: 1 };

  const places = mapDebtToCountedPlace(debt);

  expect(places).toEqual([
    { ruleSet: "hone", check: LOOP, file: order.value, findings: 3, held: 1 },
  ]);
});
