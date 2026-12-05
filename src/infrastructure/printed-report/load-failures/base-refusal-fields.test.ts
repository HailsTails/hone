import { assert, describe, expect, it } from "vitest";

import type { BaseRefusal } from "../../../domain/repository/base-refusal.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import { mapBaseRefusalToFields } from "./base-refusal-fields.ts";

describe("mapBaseRefusalToFields", () => {
  it.each<{
    readonly name: string;
    readonly failure: BaseRefusal;
    readonly fields: readonly string[];
  }>([
    {
      name: "a target that is not a commit in the clone",
      failure: { kind: "target-unreadable", target: "refs/remotes/origin/HEAD" },
      fields: [
        "target-unreadable",
        "refs/remotes/origin/HEAD",
        "is not a commit in this clone; fetch it",
      ],
    },
    {
      name: "a target with no merge base with HEAD",
      failure: { kind: "target-without-merge-base", target: "refs/remotes/origin/HEAD" },
      fields: [
        "target-without-merge-base",
        "refs/remotes/origin/HEAD",
        "shares no history with HEAD in this clone; a shallow clone needs more history, such as from git fetch --unshallow",
      ],
    },
    {
      name: "a remote's default branch that is not a commit in the clone",
      failure: { kind: "default-branch-unreadable", remote: "upstream" },
      fields: [
        "default-branch-unreadable",
        "refs/remotes/upstream/HEAD",
        "is not a commit in this clone; fetch upstream and run git remote set-head upstream --auto, then push again",
      ],
    },
    {
      name: "a remote's default branch with no merge base with HEAD",
      failure: { kind: "default-branch-without-merge-base", remote: "upstream" },
      fields: [
        "default-branch-without-merge-base",
        "refs/remotes/upstream/HEAD",
        "shares no history with HEAD in this clone; in a shallow clone, run git fetch --unshallow upstream, then push again",
      ],
    },
    {
      name: "a revision with no merge base with HEAD",
      failure: { kind: "revision-without-merge-base", revision: "origin/main" },
      fields: [
        "revision-without-merge-base",
        "origin/main",
        "shares no history with HEAD in this clone; a shallow clone needs more history, such as from git fetch --unshallow",
      ],
    },
    {
      name: "a run given no base",
      failure: { kind: "base-required" },
      fields: [
        "base-required",
        "give --base-revision or --target, or set target in hone.config.json",
      ],
    },
  ])("names $name", ({ failure, fields }) => {
    const mapped = mapBaseRefusalToFields({ failure });

    expect(mapped).toEqual(fields);
  });

  it("names a landing commit outside HEAD's history", () => {
    const revision = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(revision.outcome === "ok");

    const mapped = mapBaseRefusalToFields({
      failure: { kind: "landing-outside-history", revision: revision.value },
    });

    expect(mapped).toEqual([
      "landing-outside-history",
      "1234567890abcdef1234567890abcdef12345678",
      "is not in HEAD's history, so no-new-findings cannot hold debt to its count there; give --target the branch this change lands on instead of --base-revision",
    ]);
  });
});
