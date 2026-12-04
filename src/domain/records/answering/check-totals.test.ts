import { expect, it } from "vitest";

import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import {
  type CheckTotal,
  createCheckTotals,
  mapTotalToStanding,
  type TotalStanding,
} from "./check-totals.ts";

const ORDER = repoPathOf("src/order.ts");
const RECEIPT = repoPathOf("src/receipt.ts");
const LEDGER = repoPathOf("src/ledger.ts");
const LOOP: CheckAddressText = "loop-keyword#loop-statement";
const LOOP_DEBT: Debt = {
  kind: "debt",
  file: ORDER,
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  reach: {
    reaches: "one-check",
    check: { name: "loop-statement", symptom: { ruleSet: "hone", name: "loop-keyword" } },
  },
  holding: { held: "stated" },
  findings: 3,
};

it("sums one check's landing counts and findings across the changed paths", () => {
  const request: Parameters<typeof createCheckTotals>[0] = {
    landing: [LOOP_DEBT, { ...LOOP_DEBT, file: LEDGER, findings: 2 }],
    observed: [
      { check: LOOP, file: RECEIPT },
      { check: LOOP, file: ORDER },
      { check: LOOP, file: RECEIPT },
      { check: LOOP, file: LEDGER },
    ],
    changed: new Set([ORDER, RECEIPT]),
  };

  const totals = createCheckTotals(request);

  expect(totals).toEqual([{ check: LOOP, landing: 3, observed: 3, files: [ORDER, RECEIPT] }]);
});

it("leaves the landing total unknown when a changed path's landing count is missing", () => {
  const { findings: _count, ...uncounted } = LOOP_DEBT;
  const request: Parameters<typeof createCheckTotals>[0] = {
    landing: [uncounted, { ...LOOP_DEBT, file: RECEIPT }],
    observed: [],
    changed: new Set([ORDER, RECEIPT]),
  };

  const totals = createCheckTotals(request);

  expect(totals).toEqual([{ check: LOOP, landing: undefined, observed: 0, files: [] }]);
});

it("gives a check found only at head a landing total of zero and skips whole-symptom debt", () => {
  const whole: Debt = { ...LOOP_DEBT, reach: { reaches: "whole-symptom" } };
  const request: Parameters<typeof createCheckTotals>[0] = {
    landing: [whole],
    observed: [{ check: "line-count#file-lines", file: ORDER }],
    changed: new Set([ORDER]),
  };

  const totals = createCheckTotals(request);

  expect(totals).toEqual([
    { check: "line-count#file-lines", landing: 0, observed: 1, files: [ORDER] },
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
