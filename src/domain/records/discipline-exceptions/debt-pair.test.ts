import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { debtPairKey, distinctDebtPairs, entryPairKey } from "./debt-pair.ts";

const LOOPS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};
const CASTS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-2"),
  clause: clauseIdOf("cast-expressions"),
};
const BASKET = "src/basket.ts";
const LEGACY = "src/legacy/report.ts";

describe("debtPairKey", () => {
  it("joins the clause text and the file", () => {
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const pairKey = debtPairKey({ clause: LOOPS, file: basket.value });

    expect(pairKey).toBe("CD-15#loops src/basket.ts");
  });
});

describe("entryPairKey", () => {
  it("keys a file carve-out entry as debtPairKey keys its pair", () => {
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const pairKey = entryPairKey({
      entry: { kind: "file-carve-out", clause: "CD-15#loops", file: "src/basket.ts" },
    });

    expect(pairKey).toBe(debtPairKey({ clause: LOOPS, file: basket.value }));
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
    const legacy = createRepoPath(LEGACY);
    assert(legacy.outcome === "ok");
    const basket = createRepoPath(BASKET);
    assert(basket.outcome === "ok");

    const distinctPairs = distinctDebtPairs({
      pairs: [
        { clause: LOOPS, file: legacy.value },
        { clause: LOOPS, file: basket.value },
        { clause: CASTS, file: basket.value },
        { clause: LOOPS, file: basket.value },
      ],
    });

    expect(distinctPairs).toEqual([
      { clause: LOOPS, file: basket.value },
      { clause: CASTS, file: basket.value },
      { clause: LOOPS, file: legacy.value },
    ]);
  });
});
