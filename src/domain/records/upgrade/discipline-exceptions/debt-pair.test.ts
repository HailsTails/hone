import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../repository/repo-path.ts";
import { clauseAddressOf } from "../../../rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../rule-set/upgrade/create-clause-address.ts";
import { createDebtPairs, readDebtPair } from "./debt-pair.ts";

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

  it.each([
    { name: "reads no pair for another clause on the file", clause: "CD-2#casts" },
    { name: "reads no pair for the clause in a team's rule set", clause: "acme/CD-15#loops" },
  ] as const)("$name", ({ clause }) => {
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
