import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import type { CheckMeasurement } from "../../runner/check-observations.ts";
import { createFindingCounts, mapPairToKey, mapPlacesToFindingCount } from "./finding-counts.ts";

describe("createFindingCounts", () => {
  it("counts the findings at each check and file", () => {
    const orderFile = createRepoPath("src/order.ts");
    assert(orderFile.outcome === "ok");

    const order = orderFile.value;
    const findings: readonly CheckMeasurement[] = [
      { check: "loop-keyword#for-of", file: order },
      { check: "loop-keyword#for-of", file: order },
      { check: "loop-keyword#while", file: order },
    ];

    const counts = createFindingCounts({ findings });

    expect(counts).toEqual(
      new Map([
        [mapPairToKey({ check: "loop-keyword#for-of", file: order }), 2],
        [mapPairToKey({ check: "loop-keyword#while", file: order }), 1],
      ]),
    );
  });

  it("counts nothing when there is no finding", () => {
    const counts = createFindingCounts({ findings: [] });

    expect(counts).toEqual(new Map());
  });
});

describe("mapPairToKey", () => {
  it("gives two places the same key only when both check and file match", () => {
    const orderFile = createRepoPath("src/order.ts");
    assert(orderFile.outcome === "ok");
    const ledgerFile = createRepoPath("src/ledger.ts");
    assert(ledgerFile.outcome === "ok");

    const order = orderFile.value;

    const keys = new Set([
      mapPairToKey({ check: "loop-keyword#for-of", file: order }),
      mapPairToKey({ check: "loop-keyword#for-of", file: order }),
      mapPairToKey({ check: "loop-keyword#while", file: order }),
      mapPairToKey({ check: "loop-keyword#for-of", file: ledgerFile.value }),
    ]);

    expect(keys.size).toBe(3);
  });
});

describe("mapPlacesToFindingCount", () => {
  it("sums the findings at each named check and file, counting a place named twice once", () => {
    const orderFile = createRepoPath("src/order.ts");
    assert(orderFile.outcome === "ok");
    const ledgerFile = createRepoPath("src/ledger.ts");
    assert(ledgerFile.outcome === "ok");

    const order = orderFile.value;
    const counts = createFindingCounts({
      findings: [
        { check: "loop-keyword#for-of", file: order },
        { check: "loop-keyword#for-of", file: order },
        { check: "loop-keyword#while", file: order },
        { check: "loop-keyword#for-of", file: ledgerFile.value },
      ],
    });

    const count = mapPlacesToFindingCount({
      counts,
      places: [
        { check: "loop-keyword#for-of", file: order },
        { check: "loop-keyword#while", file: order },
        { check: "loop-keyword#for-of", file: order },
      ],
    });

    expect(count).toBe(3);
  });

  it("counts 0 at a check and file with no finding", () => {
    const orderFile = createRepoPath("src/order.ts");
    assert(orderFile.outcome === "ok");

    const counts = createFindingCounts({ findings: [] });

    const count = mapPlacesToFindingCount({
      counts,
      places: [{ check: "loop-keyword#for-of", file: orderFile.value }],
    });

    expect(count).toBe(0);
  });
});
