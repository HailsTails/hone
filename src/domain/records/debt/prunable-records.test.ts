import { assert, describe, expect, it } from "vitest";

import type { RunReport } from "../../report/run-report.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import type { AuthorisedLocation, Debt, PlacedRecord } from "../hone-records/hone-record.ts";
import { mapReportToPrunableRecords } from "./prunable-records.ts";

const CLAIMED_TYPE = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const LOCATIONS_FILE = "hone-records/authorised-locations/claimed-type.json";

const WEBHOOK_FILE = "src/adapters/webhook.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const ORDER_FILE = "src/orders/order.ts";

const HELD_LOCATION = {
  kind: "authorised-location",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "one-check", check: { name: "cast-expressions", symptom: CLAIMED_TYPE } },
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: {
        kind: "unknown-case",
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
      },
    },
    whyChain: {
      whys: [
        { why: "Why one?", because: "Because one.", evidence: "src/one.ts:1" },
        { why: "Why two?", because: "Because two.", evidence: "src/two.ts:2" },
        { why: "Why three?", because: "Because three.", evidence: "src/three.ts:3" },
        { why: "Why four?", because: "Because four.", evidence: "src/four.ts:4" },
        { why: "Why five?", because: "Because five.", evidence: "src/five.ts:5" },
      ],
      rootCause: "The root.",
      rootEvidence: "`git grep root` shows src/root.ts:9",
      readback: "The root, therefore five.",
      owner: "capture 01a0b421",
    },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const HELD_DEBT = {
  kind: "debt",
  symptom: CLAIMED_TYPE,
  reach: { reaches: "whole-symptom" },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

describe("mapReportToPrunableRecords", () => {
  it("keeps each stale record that is not debt, leaving stale debt and stale exclude entries out", () => {
    const goneFolder = createRepoPath("src/gone");
    assert(goneFolder.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const locationsFile = createRepoPath(LOCATIONS_FILE);
    assert(locationsFile.outcome === "ok");
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const heldDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...HELD_DEBT, file: orderFile.value },
    };
    const heldLocation: PlacedRecord = {
      place: { file: locationsFile.value, index: 0 },
      record: { ...HELD_LOCATION, file: webhookFile.value },
    };

    const report: Pick<RunReport, "stale"> = {
      stale: [
        { kind: "record", record: { placed: heldDebt, reason: "file-gone" } },
        { kind: "record", record: { placed: heldLocation, reason: "credited-nothing" } },
        { kind: "exclude", exclude: goneFolder.value },
      ],
    };

    const staleRecords = mapReportToPrunableRecords({ report });

    expect(staleRecords).toEqual([{ placed: heldLocation, reason: "credited-nothing" }]);
  });

  it("leaves a miscounted debt record out, which prune-debt recounts instead", () => {
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const report: Pick<RunReport, "stale"> = {
      stale: [
        {
          kind: "record",
          record: {
            reason: "miscounted",
            measured: "every-check",
            place: { file: debtFile.value, index: 0 },
            debt: { ...HELD_DEBT, file: orderFile.value, findings: 3 },
            recorded: 3,
            answered: 1,
          },
        },
      ],
    };

    const records = mapReportToPrunableRecords({ report });

    expect(records).toEqual([]);
  });

  it("leaves an authorised location whose binding lacks a specific its findings report", () => {
    const locationsFile = createRepoPath(LOCATIONS_FILE);
    assert(locationsFile.outcome === "ok");
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const heldLocation: PlacedRecord = {
      place: { file: locationsFile.value, index: 0 },
      record: { ...HELD_LOCATION, file: webhookFile.value },
    };
    const report: Pick<RunReport, "stale"> = {
      stale: [
        {
          kind: "lacking-binding",
          lacking: { placed: heldLocation, lacking: ["target-type"] },
        },
      ],
    };

    const records = mapReportToPrunableRecords({ report });

    expect(records).toEqual([]);
  });
});
