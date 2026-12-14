import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { everyOk } from "../../settings/every-ok.ts";
import { debtPairKey, distinctDebtPairs, entryPairKey } from "./debt-pair.ts";

const BASKET = "src/basket.ts";
const LEGACY = "src/legacy/report.ts";

describe("debtPairKey", () => {
  it("joins the clause text and the file", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const pairKey = debtPairKey({ clause: loops.value, file: basket.value });

    expect(pairKey).toBe("CD-15#loops src/basket.ts");
  });
});

describe("entryPairKey", () => {
  it("keys a file carve-out entry as debtPairKey keys its pair", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const pairKey = entryPairKey({
      entry: { kind: "file-carve-out", clause: "CD-15#loops", file: "src/basket.ts" },
    });

    const pairKeyOfPair = debtPairKey({ clause: loops.value, file: basket.value });

    expect(pairKey).toBe(pairKeyOfPair);
  });

  it("keys an authorised location entry by its clause and file", () => {
    const pairKey = entryPairKey({
      entry: {
        kind: "authorised-location",
        clause: "CD-15#loops",
        file: "src/basket.ts",
        reason: "the one loop",
      },
    });

    expect(pairKey).toBe("CD-15#loops src/basket.ts");
  });

  it("gives no key to a clause-wide carve-out, which names no file", () => {
    const pairKey = entryPairKey({
      entry: {
        kind: "clause-wide-carve-out",
        clause: "CD-15#loops",
        reason: "migrating",
        whyChain: [],
      },
    });

    expect(pairKey).toBeUndefined();
  });

  it("gives no key to an entry whose clause does not parse", () => {
    const pairKey = entryPairKey({
      entry: { kind: "file-carve-out", clause: "not a clause", file: "src/basket.ts" },
    });

    expect(pairKey).toBeUndefined();
  });
});

describe("distinctDebtPairs", () => {
  it("keeps one of each pair, ordered by file and then by clause", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, casts] = addresses.value;
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const distinctPairs = distinctDebtPairs({
      pairs: [
        { clause: loops, file: legacy.value },
        { clause: loops, file: basket.value },
        { clause: casts, file: basket.value },
        { clause: loops, file: basket.value },
      ],
    });

    expect(distinctPairs).toEqual([
      { clause: loops, file: basket.value },
      { clause: casts, file: basket.value },
      { clause: loops, file: legacy.value },
    ]);
  });
});
