import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { clauseAddressOf } from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { createDebtPairs, readDebtPair, readEntryDebtPair } from "./debt-pair.ts";

describe("readDebtPair", () => {
  it("reads the held pair of a clause with the same parts on the same file", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const basket = createRepoPath("src/basket.ts");
    assert(basket.outcome === "ok");
    const held = { clause: { ...loops.value }, file: basket.value };
    const pairs = createDebtPairs({ pairs: [held] });

    const read = readDebtPair({ pairs, pair: { clause: loops.value, file: basket.value } });

    expect(read).toBe(held);
  });

  it("reads no pair for another file of the clause", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const basket = createRepoPath("src/basket.ts");
    assert(basket.outcome === "ok");
    const legacy = createRepoPath("src/legacy.ts");
    assert(legacy.outcome === "ok");
    const pairs = createDebtPairs({ pairs: [{ clause: loops.value, file: basket.value }] });

    const read = readDebtPair({ pairs, pair: { clause: loops.value, file: legacy.value } });

    expect(read).toBeUndefined();
  });

  it.each<{ readonly name: string; readonly clause: string }>([
    { name: "reads no pair for another clause on the file", clause: "CD-2#casts" },
    { name: "reads no pair for the clause in a team's rule set", clause: "acme/CD-15#loops" },
  ])("$name", ({ clause }) => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const basket = createRepoPath("src/basket.ts");
    assert(basket.outcome === "ok");
    const asked = clauseAddressOf({ text: clause });
    assert(asked !== "not-a-clause-address");
    const pairs = createDebtPairs({ pairs: [{ clause: loops.value, file: basket.value }] });

    const read = readDebtPair({ pairs, pair: { clause: asked, file: basket.value } });

    expect(read).toBeUndefined();
  });
});

describe("readEntryDebtPair", () => {
  it.each<{ readonly name: string; readonly kind: "file-carve-out" | "authorised-location" }>([
    { name: "reads the held pair a file carve-out entry names", kind: "file-carve-out" },
    { name: "reads the held pair an authorised location entry names", kind: "authorised-location" },
  ])("$name", ({ kind }) => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const basket = createRepoPath("src/basket.ts");
    assert(basket.outcome === "ok");
    const held = { clause: loops.value, file: basket.value };
    const pairs = createDebtPairs({ pairs: [held] });

    const read = readEntryDebtPair({
      pairs,
      entry: { kind, clause: "CD-15#loops", file: "src/basket.ts", reason: "the one loop" },
    });

    expect(read).toBe(held);
  });

  it("reads no pair for a clause-wide carve-out entry", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const basket = createRepoPath("src/basket.ts");
    assert(basket.outcome === "ok");
    const pairs = createDebtPairs({ pairs: [{ clause: loops.value, file: basket.value }] });

    const read = readEntryDebtPair({
      pairs,
      entry: {
        kind: "clause-wide-carve-out",
        clause: "CD-15#loops",
        reason: "legacy",
        whyChain: [],
      },
    });

    expect(read).toBeUndefined();
  });

  it("reads no pair for an entry whose clause does not parse", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const basket = createRepoPath("src/basket.ts");
    assert(basket.outcome === "ok");
    const pairs = createDebtPairs({ pairs: [{ clause: loops.value, file: basket.value }] });

    const read = readEntryDebtPair({
      pairs,
      entry: { kind: "file-carve-out", clause: "not a clause", file: "src/basket.ts" },
    });

    expect(read).toBeUndefined();
  });
});
