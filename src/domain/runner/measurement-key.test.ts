import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../repository/repo-path.ts";
import { mapPairToKey } from "./measurement-key.ts";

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
