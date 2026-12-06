import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { Result } from "../../../domain/result.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { baseRevisionAvailabilityOf, computeTouchedSet } from "./touched-set.ts";

const REPO_ROOT = absoluteRootOf("/repo");
const A = "a.ts";
const B = "src/b.md";

const FAILURE: GitFailure = {
  kind: "git-failed",
  command: "git diff --name-only -z HEAD",
  detail: "fatal: bad revision",
};

const FAILED: Result<readonly RepoPath[], GitFailure> = {
  outcome: "failed",
  error: FAILURE,
};

const createGitStub = (changedSince: GitPort["changedSince"]): GitPort => ({
  trackedPaths: vi.fn<GitPort["trackedPaths"]>().mockReturnValue({ outcome: "ok", value: [] }),
  changedSince,
  contentInBase: vi.fn<GitPort["contentInBase"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi.fn<GitPort["renamedSince"]>(),
});

describe("computeTouchedSet", () => {
  it("measures the de-duplicated changed paths when a base revision is given", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const b = createRepoPath(B);
    assert(b.outcome === "ok");
    const okPaths: Result<readonly RepoPath[], GitFailure> = {
      outcome: "ok",
      value: [a.value, b.value, a.value],
    };

    const changedSince = vi.fn<GitPort["changedSince"]>().mockReturnValue(okPaths);

    const touched = computeTouchedSet({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: "abc123",
      git: createGitStub(changedSince),
    });

    expect(touched).toEqual({ measured: "yes", paths: new Set([a.value, b.value]) });
  });

  it("asks git for the changes since the given base under the given root", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const b = createRepoPath(B);
    assert(b.outcome === "ok");
    const okPaths: Result<readonly RepoPath[], GitFailure> = {
      outcome: "ok",
      value: [a.value, b.value, a.value],
    };
    const changedSince = vi.fn<GitPort["changedSince"]>().mockReturnValue(okPaths);

    computeTouchedSet({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: "abc123",
      git: createGitStub(changedSince),
    });

    expect(changedSince).toHaveBeenCalledWith({
      repoRoot: "/repo",
      baseRevision: "abc123",
      baseScope: "merge-base",
    });
  });

  it("is unmeasured with no-base-revision when no base revision is given", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const b = createRepoPath(B);
    assert(b.outcome === "ok");
    const okPaths: Result<readonly RepoPath[], GitFailure> = {
      outcome: "ok",
      value: [a.value, b.value, a.value],
    };
    const changedSince = vi.fn<GitPort["changedSince"]>().mockReturnValue(okPaths);

    const touched = computeTouchedSet({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: undefined,
      git: createGitStub(changedSince),
    });

    expect(touched).toEqual({ measured: "no", base: { state: "not-given" } });
  });

  it("does not run git when no base revision is given", () => {
    const a = createRepoPath(A);
    assert(a.outcome === "ok");
    const b = createRepoPath(B);
    assert(b.outcome === "ok");
    const okPaths: Result<readonly RepoPath[], GitFailure> = {
      outcome: "ok",
      value: [a.value, b.value, a.value],
    };
    const changedSince = vi.fn<GitPort["changedSince"]>().mockReturnValue(okPaths);

    computeTouchedSet({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: undefined,
      git: createGitStub(changedSince),
    });

    expect(changedSince).not.toHaveBeenCalled();
  });

  it("is unmeasured with the base git failed on, carrying git's own message, when git fails", () => {
    const changedSince = vi.fn<GitPort["changedSince"]>().mockReturnValue(FAILED);

    const touched = computeTouchedSet({
      baseScope: "merge-base",
      repoRoot: REPO_ROOT,
      baseRevision: "abc123",
      git: createGitStub(changedSince),
    });

    expect(touched).toEqual({
      measured: "no",
      base: { state: "git-failed", revision: "abc123", gitMessage: "fatal: bad revision" },
    });
  });
});

describe("baseRevisionAvailabilityOf", () => {
  it("keeps the first line git wrote when git fails otherwise", () => {
    const availability = baseRevisionAvailabilityOf({
      revision: "HEAD",
      failure: {
        kind: "git-failed",
        command: "git ls-tree",
        detail:
          "\n  fatal: path 'pkg/discipline-exceptions.json' does not exist in 'HEAD'  \nhint: more\n",
      },
    });

    expect(availability).toEqual({
      state: "git-failed",
      revision: "HEAD",
      gitMessage: "fatal: path 'pkg/discipline-exceptions.json' does not exist in 'HEAD'",
    });
  });

  it("keeps an empty message when git wrote none", () => {
    const availability = baseRevisionAvailabilityOf({
      revision: "HEAD",
      failure: { kind: "git-failed", command: "git ls-tree", detail: "" },
    });

    expect(availability).toEqual({ state: "git-failed", revision: "HEAD", gitMessage: "" });
  });
});

it("passes the pinned-ancestor requirement through to change measurement", () => {
  const a = createRepoPath(A);
  assert(a.outcome === "ok");
  const b = createRepoPath(B);
  assert(b.outcome === "ok");
  const okPaths: Result<readonly RepoPath[], GitFailure> = {
    outcome: "ok",
    value: [a.value, b.value, a.value],
  };

  const changedSince = vi.fn<GitPort["changedSince"]>().mockReturnValue(okPaths);

  const touched = computeTouchedSet({
    repoRoot: REPO_ROOT,
    baseRevision: "pinned",
    baseScope: "pinned-ancestor",
    git: createGitStub(changedSince),
  });

  expect(changedSince).toHaveBeenCalledExactlyOnceWith({
    repoRoot: REPO_ROOT,
    baseRevision: "pinned",
    baseScope: "pinned-ancestor",
  });
  expect(touched).toEqual({
    measured: "pinned-ancestor",
    paths: new Set([a.value, b.value]),
    landingRevision: "pinned",
  });
});
