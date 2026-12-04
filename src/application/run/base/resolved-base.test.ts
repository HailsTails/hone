import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import type { GitCommitPort } from "../../ports/git-commit-port.ts";
import { createBranchPoint, createResolvedBase } from "./resolved-base.ts";

describe("createResolvedBase", () => {
  it("leaves the base unmeasured and asks git nothing when no base is given", () => {
    const readCommit = vi.fn<GitCommitPort["readCommit"]>();
    const readMergeBase = vi.fn<GitCommitPort["readMergeBase"]>();

    const resolved = createResolvedBase({
      request: { kind: "none" },
      git: { readCommit, readMergeBase },
      repoRoot: absoluteRootOf("/work/shop"),
    });

    expect({
      resolved,
      readCommit: readCommit.mock.calls,
      readMergeBase: readMergeBase.mock.calls,
    }).toEqual({
      resolved: { outcome: "ok", value: { measured: "no", base: { state: "not-given" } } },
      readCommit: [],
      readMergeBase: [],
    });
  });

  it("resolves a given commit in HEAD's history to itself for both changes and records", () => {
    const resolvedCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(resolvedCommit.outcome === "ok");

    const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
      outcome: "ok",
      value: resolvedCommit.value,
    });
    const readMergeBase = vi.fn<GitCommitPort["readMergeBase"]>().mockReturnValue({
      outcome: "ok",
      value: resolvedCommit.value,
    });

    const resolved = createResolvedBase({
      request: { kind: "commit", revision: "origin/main" },
      git: { readCommit, readMergeBase },
      repoRoot: absoluteRootOf("/work/shop"),
    });

    expect({
      resolved,
      readCommit: readCommit.mock.calls,
      readMergeBase: readMergeBase.mock.calls,
    }).toEqual({
      resolved: {
        outcome: "ok",
        value: {
          measured: "yes",
          changesSince: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          recordsAt: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          provenance: "in-history",
        },
      },
      readCommit: [[{ repoRoot: "/work/shop", revision: "origin/main" }]],
      readMergeBase: [
        [{ repoRoot: "/work/shop", commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }],
      ],
    });
  });

  it("measures changes from the merge base and reads records at the commit when the commit is outside HEAD's history", () => {
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const mergeBaseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(mergeBaseCommit.outcome === "ok");

    const resolved = createResolvedBase({
      request: { kind: "commit", revision: "1234567890abcdef1234567890abcdef12345678" },
      git: {
        readCommit: () => ({
          outcome: "ok",
          value: givenCommit.value,
        }),
        readMergeBase: () => ({
          outcome: "ok",
          value: mergeBaseCommit.value,
        }),
      },
      repoRoot: absoluteRootOf("/work/shop"),
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: {
        measured: "yes",
        changesSince: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
        recordsAt: "1234567890abcdef1234567890abcdef12345678",
        provenance: "outside-history",
        revision: "1234567890abcdef1234567890abcdef12345678",
      },
    });
  });

  it("leaves the base unmeasured, naming the given revision, when git cannot read it as a commit", () => {
    const resolved = createResolvedBase({
      request: { kind: "commit", revision: "origin/gone" },
      git: {
        readCommit: () => ({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git rev-parse",
            detail: "fatal: Needed a single revision\nmore",
          },
        }),
        readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
      },
      repoRoot: absoluteRootOf("/work/shop"),
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "origin/gone",
          gitMessage: "fatal: Needed a single revision",
        },
      },
    });
  });

  it("leaves the base unmeasured, naming the given revision, when git finds no merge base", () => {
    const givenCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(givenCommit.outcome === "ok");

    const resolved = createResolvedBase({
      request: { kind: "commit", revision: "origin/main" },
      git: {
        readCommit: () => ({
          outcome: "ok",
          value: givenCommit.value,
        }),
        readMergeBase: () => ({
          outcome: "failed",
          error: { kind: "git-failed", command: "git merge-base", detail: "exit 1" },
        }),
      },
      repoRoot: absoluteRootOf("/work/shop"),
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: {
        measured: "no",
        base: { state: "git-failed", revision: "origin/main", gitMessage: "exit 1" },
      },
    });
  });

  it("resolves a target to its branch point with HEAD for both changes and records", () => {
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const mergeBaseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(mergeBaseCommit.outcome === "ok");

    const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
      outcome: "ok",
      value: givenCommit.value,
    });

    const resolved = createResolvedBase({
      request: { kind: "target", target: "refs/remotes/origin/HEAD" },
      git: {
        readCommit,
        readMergeBase: () => ({
          outcome: "ok",
          value: mergeBaseCommit.value,
        }),
      },
      repoRoot: absoluteRootOf("/work/shop"),
    });

    expect({ resolved, readCommit: readCommit.mock.calls }).toEqual({
      resolved: {
        outcome: "ok",
        value: {
          measured: "yes",
          changesSince: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          recordsAt: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          provenance: "branch-point",
          target: "refs/remotes/origin/HEAD",
        },
      },
      readCommit: [[{ repoRoot: "/work/shop", revision: "refs/remotes/origin/HEAD" }]],
    });
  });
});

describe("createBranchPoint", () => {
  it("refuses a target git cannot read as a commit", () => {
    const resolved = createBranchPoint({
      target: "refs/remotes/origin/HEAD",
      git: {
        readCommit: () => ({
          outcome: "failed",
          error: { kind: "git-failed", command: "git rev-parse", detail: "fatal: bad revision" },
        }),
        readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
      },
      repoRoot: absoluteRootOf("/work/shop"),
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: { kind: "target-unreadable", target: "refs/remotes/origin/HEAD" },
    });
  });

  it("refuses a target with no merge base with HEAD", () => {
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");

    const resolved = createBranchPoint({
      target: "refs/remotes/origin/HEAD",
      git: {
        readCommit: () => ({
          outcome: "ok",
          value: givenCommit.value,
        }),
        readMergeBase: () => ({
          outcome: "failed",
          error: { kind: "git-failed", command: "git merge-base", detail: "exit 1" },
        }),
      },
      repoRoot: absoluteRootOf("/work/shop"),
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: { kind: "target-without-merge-base", target: "refs/remotes/origin/HEAD" },
    });
  });
});
