import { describe, expect, it } from "vitest";

import type { RunReport } from "../../report/run-report.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { mapReportToPrunableRecords } from "./prunable-records.ts";

const CLAIMED_TYPE = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

const HELD_LOCATION: PlacedRecord = {
  place: { file: repoPathOf("hone-records/authorised-locations/claimed-type.json"), index: 0 },
  record: {
    kind: "authorised-location",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "one-check", check: { name: "cast-expressions", symptom: CLAIMED_TYPE } },
    file: repoPathOf("src/adapters/webhook.ts"),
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
  },
};

const HELD_DEBT: PlacedRecord = {
  place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 0 },
  record: {
    kind: "debt",
    symptom: CLAIMED_TYPE,
    reach: { reaches: "whole-symptom" },
    file: repoPathOf("src/orders/order.ts"),
    holding: { held: "stated" },
  },
};

describe("mapReportToPrunableRecords", () => {
  it("keeps each stale record that is not debt, leaving stale debt and stale exclude entries out", () => {
    const report: Pick<RunReport, "stale"> = {
      stale: [
        { kind: "record", record: { placed: HELD_DEBT, reason: "file-gone" } },
        { kind: "record", record: { placed: HELD_LOCATION, reason: "credited-nothing" } },
        { kind: "exclude", exclude: repoPathOf("src/gone") },
      ],
    };

    const staleRecords = mapReportToPrunableRecords({ report });

    expect(staleRecords).toEqual([{ placed: HELD_LOCATION, reason: "credited-nothing" }]);
  });

  it("leaves an over-counted debt record out, which prune-debt lowers instead", () => {
    const report: Pick<RunReport, "stale"> = {
      stale: [
        {
          kind: "record",
          record: {
            reason: "over-counted",
            place: HELD_DEBT.place,
            debt: {
              kind: "debt",
              symptom: CLAIMED_TYPE,
              reach: { reaches: "whole-symptom" },
              file: repoPathOf("src/orders/order.ts"),
              findings: 3,
              holding: { held: "stated" },
            },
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
    const report: Pick<RunReport, "stale"> = {
      stale: [
        {
          kind: "lacking-binding",
          lacking: { placed: HELD_LOCATION, lacking: ["target-type"] },
        },
      ],
    };

    const records = mapReportToPrunableRecords({ report });

    expect(records).toEqual([]);
  });
});
