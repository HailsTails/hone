import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { readDiffSinceCommit } from "./read-diff-since-commit.ts";

describe("readDiffSinceCommit", () => {
  it("measures the de-duplicated paths changed since the base commit", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(sinceCommit.outcome === "ok");
    const paths = everyOk({ entries: ["a.ts", "src/b.md"] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [first, second] = paths.value;

    const touched = readDiffSinceCommit({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
      git: {
        changedSince: vi.fn<GitPort["changedSince"]>().mockReturnValue({
          outcome: "ok",
          value: [first, second, first],
        }),
      },
    });

    expect(touched).toEqual({
      measured: "yes",
      paths: new Set(["a.ts", "src/b.md"]),
    });
  });

  it("asks git for the changes since the base commit under the given root", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(sinceCommit.outcome === "ok");
    const changedSince = vi
      .fn<GitPort["changedSince"]>()
      .mockReturnValue({ outcome: "ok", value: [] });

    readDiffSinceCommit({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
      git: { changedSince },
    });

    expect(changedSince.mock.calls).toEqual([
      [{ repoRoot: "/repo", since: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }],
    ]);
  });

  it("is unmeasured with the commit git failed on, carrying git's own message, when git fails", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(sinceCommit.outcome === "ok");

    const touched = readDiffSinceCommit({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
      git: {
        changedSince: vi.fn<GitPort["changedSince"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "git-failed",
            command: "git diff --name-only -z HEAD",
            fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
          },
        }),
      },
    });

    expect(touched).toEqual({
      measured: "no",
      base: {
        state: "git-failed",
        revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
        failure: {
          kind: "git-failed",
          command: "git diff --name-only -z HEAD",
          fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision" },
        },
      },
    });
  });
});
