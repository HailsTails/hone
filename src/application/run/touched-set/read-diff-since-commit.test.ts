import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import { createCommit } from "../../../domain/repository/commit.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { Result } from "../../../domain/result.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { readDiffSinceCommit } from "./read-diff-since-commit.ts";

const REPO_ROOT = absoluteRootOf("/repo");
const A = repoPathOf("a.ts");
const B = repoPathOf("src/b.md");

const FAILURE: GitFailure = {
  kind: "git-failed",
  command: "git diff --name-only -z HEAD",
  detail: "fatal: bad revision",
};

const okPaths = (): Result<readonly (typeof A)[], GitFailure> => ({
  outcome: "ok",
  value: [A, B, A],
});

const failed = (): Result<readonly (typeof A)[], GitFailure> => ({
  outcome: "failed",
  error: FAILURE,
});

const createGitStub = (changedSince: GitPort["changedSince"]): GitPort => ({
  trackedPaths: () => ({ outcome: "ok", value: [] }),
  changedSince,
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi.fn<GitPort["renamedSince"]>(),
});

describe("readDiffSinceCommit", () => {
  it("measures the de-duplicated paths changed since the base commit", () => {
    const sinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(sinceCommit.outcome === "ok");

    const touched = readDiffSinceCommit({
      repoRoot: REPO_ROOT,
      since: sinceCommit.value,
      git: createGitStub(okPaths),
    });

    expect(touched).toEqual({ measured: "yes", paths: new Set([A, B]) });
  });

  it("asks git for the changes since the base commit under the given root", () => {
    const sinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(sinceCommit.outcome === "ok");

    const changedSince = vi.fn<GitPort["changedSince"]>().mockReturnValue(okPaths());

    readDiffSinceCommit({
      repoRoot: REPO_ROOT,
      since: sinceCommit.value,
      git: createGitStub(changedSince),
    });

    expect(changedSince.mock.calls).toEqual([
      [{ repoRoot: "/repo", since: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" }],
    ]);
  });

  it("is unmeasured with the commit git failed on, carrying git's own message, when git fails", () => {
    const sinceCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(sinceCommit.outcome === "ok");

    const touched = readDiffSinceCommit({
      repoRoot: REPO_ROOT,
      since: sinceCommit.value,
      git: createGitStub(failed),
    });

    expect(touched).toEqual({
      measured: "no",
      base: {
        state: "git-failed",
        revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
        gitMessage: "fatal: bad revision",
      },
    });
  });
});
