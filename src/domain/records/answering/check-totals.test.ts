import { assert, expect, it } from "vitest";

import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import {
  type CheckTotal,
  createCheckTotals,
  mapTotalsToIncreased,
  mapTotalToStanding,
} from "./check-totals.ts";

const ORDER = "src/order.ts";
const RECEIPT = "src/receipt.ts";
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
  const ledger = createRepoPath("src/ledger.ts");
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

it("lists a check's files in code-unit order, so an upper-case path sorts before a lower-case one", () => {
  const zeta = createRepoPath("src/Zeta.ts");
  assert(zeta.outcome === "ok");
  const alpha = createRepoPath("src/alpha.ts");
  assert(alpha.outcome === "ok");
  const request: Parameters<typeof createCheckTotals>[0] = {
    landing: [],
    observed: [
      { ruleSet: "hone", check: LOOP, file: alpha.value },
      { ruleSet: "hone", check: LOOP, file: zeta.value },
    ],
    changed: new Set([alpha.value, zeta.value]),
    baselined: [],
  };

  const totals = createCheckTotals(request);

  expect(totals).toEqual([
    { check: LOOP, landing: 0, observed: 2, files: [zeta.value, alpha.value] },
  ]);
});

it("lists the checks in code-unit order of their addresses, so `#` sorts before `-`", () => {
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const request: Parameters<typeof createCheckTotals>[0] = {
    landing: [],
    observed: [
      { ruleSet: "hone", check: "loop-keyword#a", file: order.value },
      { ruleSet: "hone", check: "loop#a", file: order.value },
    ],
    changed: new Set([order.value]),
    baselined: [],
  };

  const totals = createCheckTotals(request);

  expect(totals).toEqual([
    { check: "loop#a", landing: 0, observed: 1, files: [order.value] },
    { check: "loop-keyword#a", landing: 0, observed: 1, files: [order.value] },
  ]);
});

it("compares same-named team and Hone checks against their own landing counts", () => {
  const order = createRepoPath(ORDER);
  assert(order.outcome === "ok");
  const acme = createRuleSetName("acme");
  assert(acme.outcome === "ok");
  const team = { name: acme.value };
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

it.each([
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
] as const)("judges a total $name", ({ total, expected }) => {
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
