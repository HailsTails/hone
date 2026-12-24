import { describe, expect, it } from "vitest";

import { gatheredOutcomes, listedOutcome } from "./gathered-outcomes.ts";
import type { Result } from "./result.ts";

describe("gatheredOutcomes", () => {
  it("is an empty ok list for no outcomes", () => {
    const gathered = gatheredOutcomes<number, string>({ outcomes: [] });

    expect(gathered).toEqual({ outcome: "ok", value: [] });
  });

  it("concatenates ok lists in order", () => {
    const outcomes: readonly Result<readonly number[], string>[] = [
      { outcome: "ok", value: [1, 2] },
      { outcome: "ok", value: [] },
      { outcome: "ok", value: [3] },
    ];

    const gathered = gatheredOutcomes({ outcomes });

    expect(gathered).toEqual({ outcome: "ok", value: [1, 2, 3] });
  });

  it("is the first failure when several fail", () => {
    const outcomes: readonly Result<readonly number[], string>[] = [
      { outcome: "ok", value: [1] },
      { outcome: "failed", error: "first" },
      { outcome: "failed", error: "second" },
    ];

    const gathered = gatheredOutcomes({ outcomes });

    expect(gathered).toEqual({ outcome: "failed", error: "first" });
  });
});

describe("listedOutcome", () => {
  it("lists an ok value as a one-entry ok list", () => {
    const listed = listedOutcome<number, string>({ outcome: { outcome: "ok", value: 3 } });

    expect(listed).toEqual({ outcome: "ok", value: [3] });
  });

  it("passes a failure through unchanged", () => {
    const listed = listedOutcome<number, string>({
      outcome: { outcome: "failed", error: "unreadable" },
    });

    expect(listed).toEqual({ outcome: "failed", error: "unreadable" });
  });
});
