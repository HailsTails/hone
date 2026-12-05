import { assert, describe, expect, it } from "vitest";

import { baseRefusalSchema } from "./base-refusal-schema.ts";

describe("baseRefusalSchema", () => {
  it.each([
    { kind: "target-unreadable", target: "origin/main" },
    { kind: "target-without-merge-base", target: "origin/main" },
    { kind: "target-git-failed", target: "origin/main", gitMessage: "fatal: bad object" },
    { kind: "default-branch-unreadable", remote: "upstream" },
    { kind: "default-branch-without-merge-base", remote: "upstream" },
    { kind: "default-branch-git-failed", remote: "upstream", gitMessage: "fatal: bad object" },
    { kind: "landing-outside-history", revision: "1234567890abcdef1234567890abcdef12345678" },
    { kind: "base-required" },
    { kind: "revision-without-merge-base", revision: "origin/main" },
  ])("reads back a base refused as $kind", (refusal) => {
    const parsed = baseRefusalSchema.safeParse(refusal);

    expect(parsed).toEqual({ success: true, data: refusal });
  });

  it("refuses a kind no base refusal has", () => {
    const parsed = baseRefusalSchema.safeParse({ kind: "base-lost", target: "origin/main" });

    assert(parsed.error !== undefined);
    expect({ success: parsed.success, issues: parsed.error.issues }).toEqual({
      success: false,
      issues: [
        {
          code: "invalid_union",
          discriminator: "kind",
          errors: [],
          message:
            "Invalid discriminator value. Expected 'target-unreadable' | 'target-without-merge-base' | 'target-git-failed' | 'default-branch-unreadable' | 'default-branch-without-merge-base' | 'default-branch-git-failed' | 'landing-outside-history' | 'base-required' | 'revision-without-merge-base'",
          note: "No matching discriminator",
          options: [
            "target-unreadable",
            "target-without-merge-base",
            "target-git-failed",
            "default-branch-unreadable",
            "default-branch-without-merge-base",
            "default-branch-git-failed",
            "landing-outside-history",
            "base-required",
            "revision-without-merge-base",
          ],
          path: ["kind"],
        },
      ],
    });
  });
});
