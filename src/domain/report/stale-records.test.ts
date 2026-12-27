import { assert, describe, expect, it } from "vitest";

import type { PlacedRecord } from "../records/hone-records/hone-record.ts";
import { createRepoPath } from "../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../rule-set/rule-set-facts.ts";
import type { StaleEntry } from "./run-report.ts";
import { mapStaleEntriesToRecords } from "./stale-records.ts";

describe("mapStaleEntriesToRecords", () => {
  it("gives each stale record in the order the run lists it, leaving excludes and bindings out", () => {
    const symptom = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const orderFile = createRepoPath("src/orders/order.ts");
    assert(orderFile.outcome === "ok");
    const invoiceFile = createRepoPath("src/orders/invoice.ts");
    assert(invoiceFile.outcome === "ok");
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");
    const orderDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom,
        reach: { reaches: "whole-symptom" },
        file: orderFile.value,
        holding: { held: "stated" },
      },
    };
    const invoiceDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 1 },
      record: {
        kind: "debt",
        symptom,
        reach: { reaches: "whole-symptom" },
        file: invoiceFile.value,
        holding: { held: "stated" },
      },
    };
    const stale: readonly StaleEntry[] = [
      { kind: "record", record: { placed: orderDebt, reason: "file-gone" } },
      { kind: "exclude", exclude: distFolder.value },
      { kind: "lacking-binding", lacking: { placed: orderDebt, lacking: ["target-type"] } },
      { kind: "record", record: { placed: invoiceDebt, reason: "credited-nothing" } },
    ];

    const records = mapStaleEntriesToRecords({ stale });

    expect(records).toEqual([
      { placed: orderDebt, reason: "file-gone" },
      { placed: invoiceDebt, reason: "credited-nothing" },
    ]);
  });
});
