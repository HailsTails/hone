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
        changesSince: baseCommit.value,
        recordsAt: baseCommit.value,
        provenance: "branch-point",
        target: "origin/main",
      },
    });

    expect(lines).toEqual([
      "base: ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e (branch point with origin/main)",
    ]);
  });

  it("says a revision outside the branch's history is outside it, pointing at --target", () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");

    const lines = mapResolvedBaseToLines({
      base: {
        measured: "yes",
        changesSince: baseCommit.value,
        recordsAt: givenCommit.value,
        provenance: "outside-history",
        revision: "origin/main",
      },
    });

    expect(lines).toEqual([
      "base: 1234567890abcdef1234567890abcdef12345678 (origin/main is outside this branch's history; --target origin/main measures from the branch point)",
    ]);
  });

  it("prints nothing for a revision in the branch's history", () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");

    const lines = mapResolvedBaseToLines({
      base: {
        measured: "yes",
        changesSince: baseCommit.value,
        recordsAt: baseCommit.value,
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
