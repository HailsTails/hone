import { assert, describe, expect, it } from "vitest";

import { createCommit } from "../../domain/repository/commit.ts";
import { mapResolvedBaseToLines } from "./base-lines.ts";

describe("mapResolvedBaseToLines", () => {
  it("names a branch point's full commit and the target it was measured against", () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");

    const lines = mapResolvedBaseToLines({
      base: {
        measured: "yes",
        commit: baseCommit.value,
        provenance: "branch-point",
        target: "origin/main",
      },
    });

    expect(lines).toEqual([
      expect.stringMatching(/^base: ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e\b.*\borigin\/main\b/u),
    ]);
  });

  it("prints nothing for a revision in the branch's history", () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");

    const lines = mapResolvedBaseToLines({
      base: {
        measured: "yes",
        commit: baseCommit.value,
        provenance: "in-history",
      },
    });

    expect(lines).toEqual([]);
  });

  it("prints nothing when no base was given", () => {
    const lines = mapResolvedBaseToLines({
      base: { measured: "no", base: { state: "not-given" } },
    });

    expect(lines).toEqual([]);
  });
});
