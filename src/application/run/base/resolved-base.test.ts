import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import type { GitCommitPort } from "../../ports/git-commit-port.ts";
import { createResolvedBase } from "./resolved-base.ts";

describe("createResolvedBase", () => {
  it("leaves the base unmeasured and asks git nothing when no base is given", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const readCommit = vi.fn<GitCommitPort["readCommit"]>();
    const readMergeBase = vi.fn<GitCommitPort["readMergeBase"]>();

    const resolved = createResolvedBase({
      baseRequest: { kind: "none" },
      git: { readCommit, readMergeBase },
      repoRoot: shop.value,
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
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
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
      baseRequest: { kind: "commit", revision: "origin/main" },
      git: { readCommit, readMergeBase },
      repoRoot: shop.value,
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
          commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          provenance: "in-history",
        },
      },
      readCommit: [[{ repoRoot: "/work/shop", revision: "origin/main" }]],
      readMergeBase: [
        [{ repoRoot: "/work/shop", commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }],
      ],
    });
  });

  it("refuses a commit outside HEAD's history, naming the revision given", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const mergeBaseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(mergeBaseCommit.outcome === "ok");

    const resolved = createResolvedBase({
      baseRequest: { kind: "commit", revision: "1234567890abcdef1234567890abcdef12345678" },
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
      repoRoot: shop.value,
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: {
        kind: "base-revision-outside-history",
        revision: "1234567890abcdef1234567890abcdef12345678",
      },
    });
  });

  it("leaves the base unmeasured, naming the given revision, when git cannot read it as a commit", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");

    const resolved = createResolvedBase({
      baseRequest: { kind: "commit", revision: "origin/gone" },
      git: {
        readCommit: () => ({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git rev-parse",
            fault: {
              kind: "parser-text",
              parser: "git",
              text: "fatal: Needed a single revision\nmore",
            },
          },
        }),
        readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
      },
      repoRoot: shop.value,
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "origin/gone",
          failure: {
            kind: "git-failed",
            command: "git rev-parse",
            fault: {
              kind: "parser-text",
              parser: "git",
              text: "fatal: Needed a single revision\nmore",
            },
          },
        },
      },
    });
  });

  it("leaves the base unmeasured, naming the given revision and git's words, when git merge-base fails", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const givenCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(givenCommit.outcome === "ok");

    const resolved = createResolvedBase({
      baseRequest: { kind: "commit", revision: "origin/main" },
      git: {
        readCommit: () => ({
          outcome: "ok",
          value: givenCommit.value,
        }),
        readMergeBase: () => ({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git merge-base",
            fault: { kind: "parser-text", parser: "git", text: "exit 1" },
          },
        }),
      },
      repoRoot: shop.value,
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: {
        measured: "no",
        base: {
          state: "git-failed",
          revision: "origin/main",
          failure: {
            kind: "git-failed",
            command: "git merge-base",
            fault: { kind: "parser-text", parser: "git", text: "exit 1" },
          },
        },
      },
    });
  });

  it("leaves the base unmeasured as sharing no history with HEAD when git finds no merge base", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const givenCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(givenCommit.outcome === "ok");

    const resolved = createResolvedBase({
      baseRequest: { kind: "commit", revision: "origin/main" },
      git: {
        readCommit: () => ({ outcome: "ok", value: givenCommit.value }),
        readMergeBase: () => ({ outcome: "failed", error: { kind: "no-merge-base" } }),
      },
      repoRoot: shop.value,
    });

    expect(resolved).toEqual({
      outcome: "ok",
      value: { measured: "no", base: { state: "without-merge-base", revision: "origin/main" } },
    });
  });

  it("refuses a target that shares no history with HEAD", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");

    const resolved = createResolvedBase({
      baseRequest: { kind: "target", target: "origin/main" },
      git: {
        readCommit: () => ({ outcome: "ok", value: givenCommit.value }),
        readMergeBase: () => ({ outcome: "failed", error: { kind: "no-merge-base" } }),
      },
      repoRoot: shop.value,
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: { kind: "target-without-merge-base", target: "origin/main" },
    });
  });

  it("measures a target from its branch point with HEAD for both changes and records", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const mergeBaseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(mergeBaseCommit.outcome === "ok");

    const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
      outcome: "ok",
      value: givenCommit.value,
    });

    const resolved = createResolvedBase({
      baseRequest: { kind: "target", target: "refs/remotes/origin/HEAD" },
      git: {
        readCommit,
        readMergeBase: () => ({
          outcome: "ok",
          value: mergeBaseCommit.value,
        }),
      },
      repoRoot: shop.value,
    });

    expect({ resolved, readCommit: readCommit.mock.calls }).toEqual({
      resolved: {
        outcome: "ok",
        value: {
          measured: "yes",
          commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          provenance: "branch-point",
          target: "refs/remotes/origin/HEAD",
        },
      },
      readCommit: [[{ repoRoot: "/work/shop", revision: "refs/remotes/origin/HEAD" }]],
    });
  });
});

describe("createResolvedBase, at a branch point", () => {
  it("refuses a target git cannot read as a commit", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");

    const resolved = createResolvedBase({
      baseRequest: { kind: "target", target: "refs/remotes/origin/HEAD" },
      git: {
        readCommit: () => ({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git rev-parse",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
          },
        }),
        readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
      },
      repoRoot: shop.value,
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: { kind: "target-unreadable", target: "refs/remotes/origin/HEAD" },
    });
  });

  it("refuses a target with git's own words when git merge-base fails", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");

    const resolved = createResolvedBase({
      baseRequest: { kind: "target", target: "origin/main" },
      git: {
        readCommit: () => ({ outcome: "ok", value: givenCommit.value }),
        readMergeBase: () => ({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git merge-base",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad object" },
          },
        }),
      },
      repoRoot: shop.value,
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: {
        kind: "target-git-failed",
        target: "origin/main",
        failure: {
          kind: "git-failed",
          command: "git merge-base",
          fault: { kind: "parser-text", parser: "git", text: "fatal: bad object" },
        },
      },
    });
  });

  it("measures a remote's default branch from its branch point with HEAD", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");
    const mergeBaseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(mergeBaseCommit.outcome === "ok");
    const readCommit = vi.fn<GitCommitPort["readCommit"]>().mockReturnValue({
      outcome: "ok",
      value: givenCommit.value,
    });

    const resolved = createResolvedBase({
      baseRequest: { kind: "default-branch", remote: "upstream" },
      git: {
        readCommit,
        readMergeBase: () => ({ outcome: "ok", value: mergeBaseCommit.value }),
      },
      repoRoot: shop.value,
    });

    expect({ resolved, readCommit: readCommit.mock.calls }).toEqual({
      resolved: {
        outcome: "ok",
        value: {
          measured: "yes",
          commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
          provenance: "branch-point",
          target: "refs/remotes/upstream/HEAD",
        },
      },
      readCommit: [[{ repoRoot: "/work/shop", revision: "refs/remotes/upstream/HEAD" }]],
    });
  });

  it("refuses a remote's default branch git cannot read, naming the remote", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");

    const resolved = createResolvedBase({
      baseRequest: { kind: "default-branch", remote: "upstream" },
      git: {
        readCommit: () => ({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git rev-parse",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
          },
        }),
        readMergeBase: vi.fn<GitCommitPort["readMergeBase"]>(),
      },
      repoRoot: shop.value,
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: { kind: "default-branch-unreadable", remote: "upstream" },
    });
  });

  it("refuses a remote's default branch with no merge base with HEAD, naming the remote", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");

    const resolved = createResolvedBase({
      baseRequest: { kind: "default-branch", remote: "upstream" },
      git: {
        readCommit: () => ({ outcome: "ok", value: givenCommit.value }),
        readMergeBase: () => ({ outcome: "failed", error: { kind: "no-merge-base" } }),
      },
      repoRoot: shop.value,
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: { kind: "default-branch-without-merge-base", remote: "upstream" },
    });
  });

  it("refuses a remote's default branch with git's own words when git merge-base fails", () => {
    const shop = createAbsoluteRoot("/work/shop");
    assert(shop.outcome === "ok");
    const givenCommit = createCommit("1234567890abcdef1234567890abcdef12345678");
    assert(givenCommit.outcome === "ok");

    const resolved = createResolvedBase({
      baseRequest: { kind: "default-branch", remote: "upstream" },
      git: {
        readCommit: () => ({ outcome: "ok", value: givenCommit.value }),
        readMergeBase: () => ({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git merge-base",
            fault: {
              kind: "parser-text",
              parser: "git",
              text: "fatal: unable to read tree 1234567\n",
            },
          },
        }),
      },
      repoRoot: shop.value,
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: {
        kind: "default-branch-git-failed",
        remote: "upstream",
        failure: {
          kind: "git-failed",
          command: "git merge-base",
          fault: {
            kind: "parser-text",
            parser: "git",
            text: "fatal: unable to read tree 1234567\n",
          },
        },
      },
    });
  });
});
