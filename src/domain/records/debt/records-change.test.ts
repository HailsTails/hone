import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import type { PruneOutcome } from "./prune-outcome.ts";
import {
  mapPruneOutcomeToRecordsChange,
  mapRecordedDebtToRecordsChange,
} from "./records-change.ts";

const LOOP_DEBT = {
  kind: "debt",
  symptom: { ruleSet: "hone", name: "loop-keyword" },
  reach: { reaches: "whole-symptom" },
  findings: 2,
  holding: { held: "stated" },
} as const satisfies Omit<Debt, "file">;

const LOOP_KEYWORD = { ruleSet: "hone", address: "loop-keyword" } as const;

const NOTHING_PRUNED = {
  debts: { removed: [], recounted: [] },
  records: [],
  excludes: [],
  fixtures: [],
} as const satisfies PruneOutcome;

describe("mapRecordedDebtToRecordsChange", () => {
  it("says record-debt that wrote nothing unchanged the records", () => {
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const ledger = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(ledger.outcome === "ok");
    const recorded = {
      outcomes: [
        { ...LOOP_KEYWORD, file: order.value, effect: "already-recorded", heldIn: ledger.value },
      ],
      moved: [],
      recounted: [],
    } as const;

    const change = mapRecordedDebtToRecordsChange(recorded);

    expect(change).toBe("unchanged");
  });

  it("says record-debt that wrote a new record changed the records", () => {
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const recorded = {
      outcomes: [{ ...LOOP_KEYWORD, file: order.value, effect: "recorded", findings: 1 }],
      moved: [],
      recounted: [],
    } as const;

    const change = mapRecordedDebtToRecordsChange(recorded);

    expect(change).toBe("changed");
  });

  it("says record-debt that wrote a repointed record changed the records", () => {
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const ledger = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(ledger.outcome === "ok");
    const recorded = {
      outcomes: [
        { ...LOOP_KEYWORD, file: order.value, effect: "already-recorded", heldIn: ledger.value },
      ],
      moved: [{ place: { file: ledger.value, index: 0 }, file: order.value }],
      recounted: [],
    } as const;

    const change = mapRecordedDebtToRecordsChange(recorded);

    expect(change).toBe("changed");
  });

  it("says record-debt that wrote a count changed the records", () => {
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const ledger = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(ledger.outcome === "ok");
    const recorded = {
      outcomes: [
        { ...LOOP_KEYWORD, file: order.value, effect: "already-recorded", heldIn: ledger.value },
      ],
      moved: [],
      recounted: [
        {
          place: { file: ledger.value, index: 0 },
          debt: { ...LOOP_DEBT, file: order.value },
          findings: 1,
        },
      ],
    } as const;

    const change = mapRecordedDebtToRecordsChange(recorded);

    expect(change).toBe("changed");
  });
});

describe("mapPruneOutcomeToRecordsChange", () => {
  it("says prune-debt that removed nothing unchanged the records", () => {
    const change = mapPruneOutcomeToRecordsChange(NOTHING_PRUNED);

    expect(change).toBe("unchanged");
  });

  it("says prune-debt that removed a debt changed the records", () => {
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const ledger = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(ledger.outcome === "ok");
    const outcome = {
      ...NOTHING_PRUNED,
      debts: {
        ...NOTHING_PRUNED.debts,
        removed: [
          {
            place: { file: ledger.value, index: 0 },
            debt: { ...LOOP_DEBT, file: order.value },
            reason: "paid",
          },
        ],
      },
    } as const;

    const change = mapPruneOutcomeToRecordsChange(outcome);

    expect(change).toBe("changed");
  });

  it("says prune-debt that lowered a count changed the records", () => {
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const ledger = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(ledger.outcome === "ok");
    const outcome = {
      ...NOTHING_PRUNED,
      debts: {
        ...NOTHING_PRUNED.debts,
        recounted: [
          {
            place: { file: ledger.value, index: 0 },
            debt: { ...LOOP_DEBT, file: order.value },
            findings: 1,
          },
        ],
      },
    } as const;

    const change = mapPruneOutcomeToRecordsChange(outcome);

    expect(change).toBe("changed");
  });

  it("says prune-debt that removed a stale record changed the records", () => {
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const ledger = createRepoPath("hone-records/debt/loop-keyword.json");
    assert(ledger.outcome === "ok");
    const outcome = {
      ...NOTHING_PRUNED,
      records: [
        {
          placed: {
            place: { file: ledger.value, index: 0 },
            record: { ...LOOP_DEBT, file: order.value },
          },
          reason: "credited-nothing",
        },
      ],
    } as const;

    const change = mapPruneOutcomeToRecordsChange(outcome);

    expect(change).toBe("changed");
  });

  it("says prune-debt that removed an exclude entry changed the records", () => {
    const generated = createRepoPath("src/generated");
    assert(generated.outcome === "ok");
    const outcome = { ...NOTHING_PRUNED, excludes: [generated.value] } as const;

    const change = mapPruneOutcomeToRecordsChange(outcome);

    expect(change).toBe("changed");
  });

  it("says prune-debt that removed a fixtures entry changed the records", () => {
    const outcome = {
      ...NOTHING_PRUNED,
      fixtures: [{ folders: ["."], name: "test-data" }],
    } as const;

    const change = mapPruneOutcomeToRecordsChange(outcome);

    expect(change).toBe("changed");
  });
});
