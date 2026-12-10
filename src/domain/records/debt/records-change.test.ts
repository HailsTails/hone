import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../repository/repo-path-of.ts";
import type { DebtOutcome } from "./debt-effects.ts";
import type { PruneOutcome } from "./prune-outcome.ts";
import {
  mapPruneOutcomeToRecordsChange,
  mapRecordedDebtToRecordsChange,
} from "./records-change.ts";

const ORDER = repoPathOf("src/order.ts");

const LEDGER = repoPathOf("hone-records/debt/loop-keyword.json");

const LOOP_DEBT = {
  kind: "debt",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  reach: { reaches: "whole-symptom" },
  file: ORDER,
  findings: 2,
  holding: { held: "stated" },
} as const;

const RECORDED: DebtOutcome = {
  ruleSet: "hone",
  address: "loop-keyword",
  file: ORDER,
  effect: "recorded",
  findings: 1,
};

const ALREADY_RECORDED: DebtOutcome = {
  ruleSet: "hone",
  address: "loop-keyword",
  file: ORDER,
  effect: "already-recorded",
  heldIn: LEDGER,
};

describe("mapRecordedDebtToRecordsChange", () => {
  it.each<{
    readonly what: string;
    readonly recorded: Parameters<typeof mapRecordedDebtToRecordsChange>[0];
    readonly change: string;
  }>([
    {
      what: "nothing",
      recorded: { outcomes: [ALREADY_RECORDED], moved: [], recounted: [] },
      change: "unchanged",
    },
    {
      what: "a new record",
      recorded: { outcomes: [RECORDED], moved: [], recounted: [] },
      change: "changed",
    },
    {
      what: "a repointed record",
      recorded: {
        outcomes: [ALREADY_RECORDED],
        moved: [{ place: { file: LEDGER, index: 0 }, file: ORDER }],
        recounted: [],
      },
      change: "changed",
    },
    {
      what: "a written count",
      recorded: {
        outcomes: [ALREADY_RECORDED],
        moved: [],
        recounted: [{ place: { file: LEDGER, index: 0 }, debt: LOOP_DEBT, findings: 1 }],
      },
      change: "changed",
    },
  ])("says record-debt that wrote $what $change the records", (row) => {
    const change = mapRecordedDebtToRecordsChange(row.recorded);

    expect(change).toBe(row.change);
  });
});

describe("mapPruneOutcomeToRecordsChange", () => {
  it.each<{ readonly what: string; readonly outcome: PruneOutcome; readonly change: string }>([
    {
      what: "nothing",
      outcome: { debts: { removed: [], recounted: [], unraised: [] }, records: [], excludes: [] },
      change: "unchanged",
    },
    {
      what: "a removed debt",
      outcome: {
        debts: {
          removed: [{ place: { file: LEDGER, index: 0 }, debt: LOOP_DEBT, reason: "paid" }],
          recounted: [],
          unraised: [],
        },
        records: [],
        excludes: [],
      },
      change: "changed",
    },
    {
      what: "a lowered count",
      outcome: {
        debts: {
          removed: [],
          recounted: [{ place: { file: LEDGER, index: 0 }, debt: LOOP_DEBT, findings: 1 }],
          unraised: [],
        },
        records: [],
        excludes: [],
      },
      change: "changed",
    },
    {
      what: "a removed stale record",
      outcome: {
        debts: { removed: [], recounted: [], unraised: [] },
        records: [
          {
            placed: { place: { file: LEDGER, index: 0 }, record: LOOP_DEBT },
            reason: "credited-nothing",
          },
        ],
        excludes: [],
      },
      change: "changed",
    },
    {
      what: "a removed exclude entry",
      outcome: {
        debts: { removed: [], recounted: [], unraised: [] },
        records: [],
        excludes: [repoPathOf("src/generated")],
      },
      change: "changed",
    },
  ])("says prune-debt that removed $what $change the records", (row) => {
    const change = mapPruneOutcomeToRecordsChange(row.outcome);

    expect(change).toBe(row.change);
  });
});
