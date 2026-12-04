import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../repository/repo-path-of.ts";
import type { CheckMeasurement } from "../../runner/check-observations.ts";
import { createFindingCounts, mapPairToKey, mapPlacesToFindingCount } from "./finding-counts.ts";

describe("createFindingCounts", () => {
  it("counts the findings at each check and file", () => {
    const order = repoPathOf("src/order.ts");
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
    const order = repoPathOf("src/order.ts");

    const keys = new Set([
      mapPairToKey({ check: "loop-keyword#for-of", file: order }),
      mapPairToKey({ check: "loop-keyword#for-of", file: order }),
      mapPairToKey({ check: "loop-keyword#while", file: order }),
      mapPairToKey({ check: "loop-keyword#for-of", file: repoPathOf("src/ledger.ts") }),
    ]);

    expect(keys.size).toBe(3);
  });
});

describe("mapPlacesToFindingCount", () => {
  it("sums the findings at each named check and file, counting a place named twice once", () => {
    const order = repoPathOf("src/order.ts");
    const counts = createFindingCounts({
      findings: [
        { check: "loop-keyword#for-of", file: order },
        { check: "loop-keyword#for-of", file: order },
        { check: "loop-keyword#while", file: order },
        { check: "loop-keyword#for-of", file: repoPathOf("src/ledger.ts") },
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
    const counts = createFindingCounts({ findings: [] });

    const count = mapPlacesToFindingCount({
      counts,
      places: [{ check: "loop-keyword#for-of", file: repoPathOf("src/order.ts") }],
    });

    expect(count).toBe(0);
  });
});
