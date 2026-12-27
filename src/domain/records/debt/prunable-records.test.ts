import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/rule-set-facts.ts";
import type { StaleRecord } from "../answering/answering.ts";
import type { Debt, PlacedRecord } from "../hone-records/hone-record.ts";
import { mapStaleToPrunableRecords } from "./prunable-records.ts";

const CLAIMED_TYPE = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const ORDER_FILE = "src/orders/order.ts";

const HELD_DEBT = {
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "whole-symptom" },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

describe("mapStaleToPrunableRecords", () => {
  it("keeps each stale record that is not debt, leaving stale debt out", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const dependencyRecordsFile = createRepoPath("hone-records/dependency-records.json");
    assert(dependencyRecordsFile.outcome === "ok");
    const heldDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...HELD_DEBT, file: orderFile.value },
    };
    const dependencyRecord: PlacedRecord = {
      place: { file: dependencyRecordsFile.value, index: 0 },
      record: {
        kind: "dependency-record",
        dependency: "zod",
        nativeWay: "hand-written parsing",
        whyNotEnough: "it repeats at each adapter",
      },
    };

    const secondDependencyRecord: PlacedRecord = {
      place: { file: dependencyRecordsFile.value, index: 1 },
      record: {
        kind: "dependency-record",
        dependency: "yaml",
        nativeWay: "hand-written parsing",
        whyNotEnough: "it repeats at each adapter",
      },
    };

    const stale: readonly StaleRecord[] = [
      { placed: dependencyRecord, reason: "credited-nothing" },
      { placed: heldDebt, reason: "file-gone" },
      { placed: secondDependencyRecord, reason: "credited-nothing" },
    ];

    const staleRecords = mapStaleToPrunableRecords({ stale });

    expect(staleRecords).toEqual([
      { placed: dependencyRecord, reason: "credited-nothing" },
      { placed: secondDependencyRecord, reason: "credited-nothing" },
    ]);
  });

  it("leaves a miscounted debt record out, which prune-debt recounts instead", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const miscounted: StaleRecord = {
      reason: "miscounted",
      measured: "every-check",
      place: { file: debtFile.value, index: 0 },
      debt: { ...HELD_DEBT, file: orderFile.value, findings: 3 },
      recorded: 3,
      answered: 1,
    };

    const records = mapStaleToPrunableRecords({ stale: [miscounted] });

    expect(records).toEqual([]);
  });
});
