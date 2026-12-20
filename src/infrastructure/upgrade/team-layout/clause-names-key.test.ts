import { describe, expect, it } from "vitest";

import { mapClauseToNamesKey } from "./clause-names-key.ts";

describe("mapClauseToNamesKey", () => {
  it("writes a clause's discipline and clause apart by the version 1 clause separator", () => {
    const clause = { discipline: "CD-1", clause: "casts" };

    const key = mapClauseToNamesKey(clause);

    expect(key).toBe("CD-1#casts");
  });
});
