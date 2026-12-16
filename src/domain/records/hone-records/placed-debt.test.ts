import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { Debt, Deviation, PlacedRecord } from "./hone-record.ts";
import {
  mapPlacedRecordToDebt,
  mapPlacedRecordsToDebtHolding,
  mapPlacedRecordsToDebts,
} from "./placed-debt.ts";

describe("mapPlacedRecordToDebt", () => {
  it("keeps the place of a debt record beside the debt", () => {
    const paths = everyOk({
      entries: ["hone-records/debt/claimed-type.json", "src/order.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [ledger, order] = paths.value;
    const debt: Debt = {
      kind: "debt",
      symptom: { ruleSet: "hone", name: "claimed-type" },
      reach: { reaches: "whole-symptom" },
      file: order,
      holding: { held: "stated" },
    };
    const placed: PlacedRecord = { place: { file: ledger, index: 2 }, record: debt };

    const placedDebt = mapPlacedRecordToDebt(placed);

    expect(placedDebt).toEqual({ place: { file: ledger, index: 2 }, debt });
  });

  it("gives no debt for a record of another kind", () => {
    const paths = everyOk({
      entries: ["hone-records/deviation/loop-keyword.json", "src/order.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [ledger, order] = paths.value;
    const deviation: Deviation = {
      kind: "deviation",
      recipe: { ruleSet: "hone", name: "loop-keyword" },
      file: order,
      reasonFails: "a",
      evidence: "b",
      ruleHolds: "c",
    };
    const placed: PlacedRecord = { place: { file: ledger, index: 0 }, record: deviation };

    const placedDebt = mapPlacedRecordToDebt(placed);

    expect(placedDebt).toBeUndefined();
  });
});

describe("mapPlacedRecordsToDebts and mapPlacedRecordsToDebtHolding", () => {
  it("lists only the debts among records of other kinds, in order, and holds debt", () => {
    const paths = everyOk({
      entries: ["hone-records/debt/claimed-type.json", "src/order.ts", "src/kept.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [ledger, order, kept] = paths.value;
    const first: Debt = {
      kind: "debt",
      symptom: { ruleSet: "hone", name: "claimed-type" },
      reach: { reaches: "whole-symptom" },
      file: order,
      holding: { held: "stated" },
    };
    const second: Debt = { ...first, file: kept };
    const deviation: Deviation = {
      kind: "deviation",
      recipe: { ruleSet: "hone", name: "loop-keyword" },
      file: order,
      reasonFails: "a",
      evidence: "b",
      ruleHolds: "c",
    };
    const records: readonly PlacedRecord[] = [
      { place: { file: ledger, index: 0 }, record: first },
      { place: { file: ledger, index: 1 }, record: deviation },
      { place: { file: ledger, index: 2 }, record: second },
    ];

    const debts = mapPlacedRecordsToDebts(records);
    const holding = mapPlacedRecordsToDebtHolding(records);

    expect(debts).toEqual([
      { place: { file: ledger, index: 0 }, debt: first },
      { place: { file: ledger, index: 2 }, debt: second },
    ]);
    expect(holding).toBe("holds-debt");
  });

  it("holds none when only records of other kinds are placed", () => {
    const paths = everyOk({
      entries: ["hone-records/deviation/loop-keyword.json", "src/order.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [ledger, order] = paths.value;
    const deviation: Deviation = {
      kind: "deviation",
      recipe: { ruleSet: "hone", name: "loop-keyword" },
      file: order,
      reasonFails: "a",
      evidence: "b",
      ruleHolds: "c",
    };
    const records: readonly PlacedRecord[] = [
      { place: { file: ledger, index: 0 }, record: deviation },
    ];

    const debts = mapPlacedRecordsToDebts(records);
    const holding = mapPlacedRecordsToDebtHolding(records);

    expect(debts).toEqual([]);
    expect(holding).toBe("holds-none");
  });
});
