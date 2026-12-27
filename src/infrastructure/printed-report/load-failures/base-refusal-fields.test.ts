import { describe, expect, it } from "vitest";

import type { BaseRefusal } from "../../../domain/repository/base-refusal.ts";
import { mapBaseRefusalToFields } from "./base-refusal-fields.ts";

describe("mapBaseRefusalToFields", () => {
  it.each<{
    readonly name: string;
    readonly failure: BaseRefusal;
    readonly fields: readonly string[];
  }>([
    {
      name: "a target that is not a commit in the clone",
      failure: { kind: "target-unreadable", target: "origin/main" },
      fields: ["target-unreadable", "origin/main", expect.any(String)],
    },
    {
      name: "a target with no merge base with HEAD",
      failure: { kind: "target-without-merge-base", target: "origin/main" },
      fields: [
        "target-without-merge-base",
        "origin/main",
        expect.stringContaining("git fetch --unshallow"),
      ],
    },
    {
      name: "a target whose branch point git could not find",
      failure: {
        kind: "target-git-failed",
        target: "origin/main",
        failure: {
          kind: "git-failed",
          command: "git diff",
          fault: { kind: "parser-text", parser: "git", text: "fatal: bad object" },
        },
      },
      fields: ["target-git-failed", "origin/main", expect.stringContaining('"fatal: bad object"')],
    },
    {
      name: "a remote's default branch that is not a commit in the clone",
      failure: { kind: "default-branch-unreadable", remote: "upstream" },
      fields: [
        "default-branch-unreadable",
        "refs/remotes/upstream/HEAD",
        expect.stringContaining("git remote set-head upstream --auto"),
      ],
    },
    {
      name: "a remote's default branch with no merge base with HEAD",
      failure: { kind: "default-branch-without-merge-base", remote: "upstream" },
      fields: [
        "default-branch-without-merge-base",
        "refs/remotes/upstream/HEAD",
        expect.stringContaining("git fetch --unshallow upstream"),
      ],
    },
    {
      name: "a remote's default branch whose branch point git could not find",
      failure: {
        kind: "default-branch-git-failed",
        remote: "upstream",
        failure: {
          kind: "git-failed",
          command: "git diff",
          fault: { kind: "parser-text", parser: "git", text: "fatal: unable to read tree 1234567" },
        },
      },
      fields: [
        "default-branch-git-failed",
        "refs/remotes/upstream/HEAD",
        expect.stringContaining('"fatal: unable to read tree 1234567"'),
      ],
    },
    {
      name: "a revision with no merge base with HEAD",
      failure: { kind: "revision-without-merge-base", revision: "origin/main" },
      fields: [
        "revision-without-merge-base",
        "origin/main",
        expect.stringContaining("git fetch --unshallow"),
      ],
    },
  ])("names $name", ({ failure, fields }) => {
    const mapped = mapBaseRefusalToFields({ failure });

    expect(mapped).toEqual(fields);
  });

  it("names a revision outside the branch's history and gives it to --target", () => {
    const failure: BaseRefusal = { kind: "base-revision-outside-history", revision: "origin/main" };

    const mapped = mapBaseRefusalToFields({ failure });

    expect(mapped).toEqual([
      "base-revision-outside-history",
      "origin/main",
      expect.stringContaining("--target origin/main"),
    ]);
  });
});
