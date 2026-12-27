import { assert, describe, expect, it } from "vitest";

import { baseRefusalSchema } from "./base-refusal-schema.ts";

describe("baseRefusalSchema", () => {
  it.each([
    { kind: "target-unreadable", target: "origin/main" },
    { kind: "target-without-merge-base", target: "origin/main" },
    {
      kind: "target-git-failed",
      target: "origin/main",
      failure: {
        kind: "git-failed",
        command: "git diff",
        fault: { kind: "parser-text", parser: "git", text: "fatal: bad object" },
      },
    },
    { kind: "default-branch-unreadable", remote: "upstream" },
    { kind: "default-branch-without-merge-base", remote: "upstream" },
    {
      kind: "default-branch-git-failed",
      remote: "upstream",
      failure: {
        kind: "git-failed",
        command: "git diff",
        fault: { kind: "parser-text", parser: "git", text: "fatal: bad object" },
      },
    },
    { kind: "base-revision-outside-history", revision: "origin/main" },
    { kind: "revision-without-merge-base", revision: "origin/main" },
  ])("reads back a base refused as $kind", (refusal) => {
    const parsed = baseRefusalSchema.safeParse(refusal);

    expect(parsed).toEqual({ success: true, data: refusal });
  });

  it("refuses a kind no base refusal has", () => {
    const parsed = baseRefusalSchema.safeParse({ kind: "base-lost", target: "origin/main" });
    assert(!parsed.success);
    const [issue] = parsed.error.issues;
    assert(issue !== undefined);

    expect(issue.path).toEqual(["kind"]);
  });
});
