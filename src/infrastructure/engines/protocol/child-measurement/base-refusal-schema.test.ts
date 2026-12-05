import { describe, expect, it } from "vitest";

import { baseRefusalSchema } from "./base-refusal-schema.ts";

describe("baseRefusalSchema", () => {
  it.each([
    { kind: "target-unreadable", target: "refs/remotes/origin/HEAD" },
    { kind: "target-without-merge-base", target: "refs/remotes/origin/HEAD" },
    { kind: "landing-outside-history", revision: "1234567890abcdef1234567890abcdef12345678" },
  ])("reads back a base refused as $kind", (refusal) => {
    const parsed = baseRefusalSchema.safeParse(refusal);

    expect(parsed).toEqual({ success: true, data: refusal });
  });

  it("refuses a kind no base refusal has", () => {
    const parsed = baseRefusalSchema.safeParse({ kind: "base-lost", target: "origin/main" });

    expect(parsed.success).toBe(false);
  });
});
