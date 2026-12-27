import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import {
  createEnvironmentOutsideRepository,
  createEnvironmentWithoutGitVariables,
  createGitChangeHistoryPort,
  createGitCommitPort,
  createGitExecutionPolicy,
  createGitHistoryPort,
  createGitPort,
  createGitPrePushPort,
  createGitTreePort,
  type GitRun,
  type GitSpawn,
} from "./git-port.ts";

const REPO_ROOT = "/repo";

const AMBIENT_ENVIRONMENT = {
  GIT_DIR: "/elsewhere/.git",
  GIT_WORK_TREE: "/elsewhere",
  GIT_INDEX_FILE: "/elsewhere/.git/index",
  PATH: "/usr/bin",
  HOME: "/home/someone",
};

const EXITED_WITH_LISTING = {
  outcome: "exited",
  status: 0,
  stdout: "c.ts\0src/a.ts\0",
  stderr: "",
} satisfies GitRun;

const GIT_EXECUTION = {
  file: "git",
  maxBuffer: 256 * 1024 * 1024,
  environment: { PATH: "/usr/bin", HOME: "/home/someone" },
};

const EXITED_EMPTY = { outcome: "exited", status: 0, stdout: "", stderr: "" } satisfies GitRun;

const EXITED_NOT_A_REPOSITORY = {
  outcome: "exited",
  status: 128,
  stdout: "",
  stderr: "fatal: not a git repository",
} satisfies GitRun;

const ERRORED_ON_BUFFER = {
  outcome: "errored",
  fault: { kind: "run-failed", failure: { kind: "output-limit-exceeded", stdout: "", stderr: "" } },
} satisfies GitRun;

const gitOver = (spawn: GitSpawn) =>
  createGitPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

describe("the pre-push Git boundary", () => {
  const head = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const remoteHead = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
  const absent = "0000000000000000000000000000000000000000";
  const update = `refs/heads/topic ${head} refs/heads/topic ${absent}\n`;

  it("asks for the remote default branch as the base for multiple updates of the same detached HEAD", () => {
    const repoRoot = createAbsoluteRoot("/repo/pkg");
    assert(repoRoot.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: `${head}\n` })
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: "H src/checked.ts\0" })
      .mockReturnValueOnce(EXITED_EMPTY);
    const git = createGitPrePushPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const readHead = {
      ...GIT_EXECUTION,
      arguments: ["-C", "/repo/pkg", "rev-parse", "--verify", "--end-of-options", "HEAD^{commit}"],
    };
    const readIndex = {
      ...GIT_EXECUTION,
      arguments: ["-C", "/repo/pkg", "ls-files", "-v", "-z"],
    };
    const diffPushedTree = {
      ...GIT_EXECUTION,
      arguments: [
        "-C",
        "/repo/pkg",
        "diff",
        "--name-only",
        "--relative",
        "-z",
        "--end-of-options",
        head,
        "--",
      ],
    };

    const resolved = git.resolveScope({
      repoRoot: repoRoot.value,
      remote: "upstream",
      updates: `${update}HEAD ${head} refs/heads/another ${remoteHead}\n`,
    });

    expect({ resolved, asked: spawn.mock.calls }).toEqual({
      resolved: { outcome: "ok", value: { kind: "check" } },
      asked: [[readHead], [readIndex], [diffPushedTree]],
    });
  });

  it("refuses incomplete updates before looking up the pushed commit", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>();
    const git = createGitPrePushPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });
    const updates = "refs/heads/topic";

    const resolved = git.resolveScope({ repoRoot: repoRoot.value, remote: "origin", updates });

    expect(resolved).toEqual({
      outcome: "failed",
      error: { kind: "pushed-refs-unreadable" },
    });
    expect(spawn).not.toHaveBeenCalled();
  });

  it("passes ref deletions without looking up HEAD or the remote default branch", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>();
    const git = createGitPrePushPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const resolved = git.resolveScope({
      repoRoot: repoRoot.value,
      remote: "origin",
      updates: `(delete) ${absent} refs/heads/topic ${remoteHead}\n`,
    });

    expect(resolved).toEqual({ outcome: "ok", value: { kind: "deletions-only" } });
    expect(spawn).not.toHaveBeenCalled();
  });

  it("refuses a pushed commit that does not match HEAD", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: `${remoteHead}\n` });
    const git = createGitPrePushPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const resolved = git.resolveScope({
      repoRoot: repoRoot.value,
      remote: "origin",
      updates: update,
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: { kind: "pushed-ref-not-checked-out", ref: "refs/heads/topic" },
    });
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it.each([
    { entry: "h src/hidden file.ts", kind: "tracked-file-assumed-unchanged" },
    { entry: "S src/hidden file.ts", kind: "tracked-file-skipped" },
    { entry: "s src/hidden file.ts", kind: "tracked-file-skipped" },
  ])(
    "refuses to rely on a diff that leaves out a file git does not check, $entry: $kind",
    ({ entry, kind }) => {
      const repoRoot = createAbsoluteRoot(REPO_ROOT);
      assert(repoRoot.outcome === "ok");
      const spawn = vi
        .fn<GitSpawn>()
        .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: `${head}\n` })
        .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: `H src/checked.ts\0${entry}\0` });
      const git = createGitPrePushPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

      const resolved = git.resolveScope({
        repoRoot: repoRoot.value,
        remote: "origin",
        updates: update,
      });

      expect(resolved).toEqual({
        outcome: "failed",
        error: { kind, file: "src/hidden file.ts" },
      });
      expect(spawn).toHaveBeenLastCalledWith({
        ...GIT_EXECUTION,
        arguments: ["-C", "/repo", "ls-files", "-v", "-z"],
      });
    },
  );

  it("refuses tracked files that differ from the pushed commit", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: `${head}\n` })
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: "H src/checked.ts\0" })
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: "src/checked.ts\0" });
    const git = createGitPrePushPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const resolved = git.resolveScope({
      repoRoot: repoRoot.value,
      remote: "origin",
      updates: update,
    });

    expect(resolved).toEqual({ outcome: "failed", error: { kind: "tracked-files-changed" } });
  });

  it("refuses updates that aren't what git gives its pre-push hook, without asking git", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>();
    const git = createGitPrePushPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const resolved = git.resolveScope({
      repoRoot: repoRoot.value,
      remote: "origin",
      updates: "refs/heads/topic\n",
    });

    expect(resolved).toEqual({ outcome: "failed", error: { kind: "pushed-refs-unreadable" } });
    expect(spawn).not.toHaveBeenCalled();
  });

  it("gives git's own failure when HEAD cannot be read", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValueOnce(ERRORED_ON_BUFFER);
    const git = createGitPrePushPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const resolved = git.resolveScope({
      repoRoot: repoRoot.value,
      remote: "origin",
      updates: update,
    });

    expect(resolved).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git -C /repo rev-parse --verify --end-of-options HEAD^{commit}",
        fault: {
          kind: "run-failed",
          failure: { kind: "output-limit-exceeded", stdout: "", stderr: "" },
        },
      },
    });
  });
});

describe("createGitCommitPort", () => {
  const commit = "cccccccccccccccccccccccccccccccccccccccc";

  it("reads the commit a revision names with option-safe arguments", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue({
      ...EXITED_EMPTY,
      stdout: `${commit}\n`,
    });
    const git = createGitCommitPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const read = git.readCommit({ repoRoot: repoRoot.value, revision: "origin/main" });

    expect({ read, asked: spawn.mock.calls }).toEqual({
      read: { outcome: "ok", value: commit },
      asked: [
        [
          {
            file: "git",
            arguments: [
              "-C",
              "/repo",
              "rev-parse",
              "--verify",
              "--end-of-options",
              "origin/main^{commit}",
            ],
            maxBuffer: 256 * 1024 * 1024,
            environment: { PATH: "/usr/bin", HOME: "/home/someone" },
          },
        ],
      ],
    });
  });

  it("reads the merge base of a commit with HEAD with option-safe arguments", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const baseCommit = createCommit(commit);
    assert(baseCommit.outcome === "ok");

    const mergeBase = "dddddddddddddddddddddddddddddddddddddddd";
    const spawn = vi.fn<GitSpawn>().mockReturnValue({
      ...EXITED_EMPTY,
      stdout: `${mergeBase}\n`,
    });
    const git = createGitCommitPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const read = git.readMergeBase({ repoRoot: repoRoot.value, commit: baseCommit.value });

    expect({ read, asked: spawn.mock.calls }).toEqual({
      read: { outcome: "ok", value: mergeBase },
      asked: [
        [
          {
            file: "git",
            arguments: ["-C", "/repo", "merge-base", "--end-of-options", commit, "HEAD"],
            maxBuffer: 256 * 1024 * 1024,
            environment: { PATH: "/usr/bin", HOME: "/home/someone" },
          },
        ],
      ],
    });
  });

  it("finds no merge base when git exits 1 saying nothing", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const baseCommit = createCommit(commit);
    assert(baseCommit.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue({
      outcome: "exited",
      status: 1,
      stdout: "",
      stderr: "",
    });
    const git = createGitCommitPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const read = git.readMergeBase({ repoRoot: repoRoot.value, commit: baseCommit.value });

    expect(read).toEqual({ outcome: "failed", error: { kind: "no-merge-base" } });
  });

  it("returns git-failed carrying stderr when git merge-base exits 1 with something to say", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const baseCommit = createCommit(commit);
    assert(baseCommit.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue({
      outcome: "exited",
      status: 1,
      stdout: "",
      stderr: "fatal: Not a valid commit name",
    });
    const git = createGitCommitPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const read = git.readMergeBase({ repoRoot: repoRoot.value, commit: baseCommit.value });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command:
          "git -C /repo merge-base --end-of-options cccccccccccccccccccccccccccccccccccccccc HEAD",
        fault: { kind: "parser-text", parser: "git", text: "fatal: Not a valid commit name" },
      },
    });
  });

  it("returns git-failed carrying every line of stderr when git cannot read the revision", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue({
      ...EXITED_NOT_A_REPOSITORY,
      stderr: "warning: refname is ambiguous\nfatal: Needed a single revision\n",
    });
    const git = createGitCommitPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const read = git.readCommit({ repoRoot: repoRoot.value, revision: "nowhere" });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git -C /repo rev-parse --verify --end-of-options nowhere^{commit}",
        fault: {
          kind: "parser-text",
          parser: "git",
          text: "warning: refname is ambiguous\nfatal: Needed a single revision\n",
        },
      },
    });
  });

  it("refuses output that is not one complete lowercase commit name", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const baseCommit = createCommit(commit);
    assert(baseCommit.outcome === "ok");

    const spawn = vi.fn<GitSpawn>().mockReturnValue(EXITED_EMPTY);
    const git = createGitCommitPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const read = git.readMergeBase({ repoRoot: repoRoot.value, commit: baseCommit.value });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command:
          "git -C /repo merge-base --end-of-options cccccccccccccccccccccccccccccccccccccccc HEAD",
        fault: { kind: "commit-name-incomplete" },
      },
    });
  });
});

describe("createGitPort trackedEntries", () => {
  it("runs git ls-files -z under the request's root", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue(EXITED_EMPTY);

    gitOver(spawn).trackedEntries({ repoRoot: repoRoot.value });

    expect(spawn).toHaveBeenCalledWith({
      ...GIT_EXECUTION,
      arguments: ["-C", "/repo", "ls-files", "-z"],
    });
  });

  it("hands git the ambient environment without any repository location variable", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue(EXITED_EMPTY);

    gitOver(spawn).trackedEntries({ repoRoot: repoRoot.value });

    expect(spawn).toHaveBeenCalledWith({
      ...GIT_EXECUTION,
      arguments: ["-C", "/repo", "ls-files", "-z"],
    });
  });

  it("splits NUL-separated output, with its trailing NUL, into unquoted file entries", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const trackedListing = gitOver(
      vi.fn<GitSpawn>().mockReturnValue(EXITED_WITH_LISTING),
    ).trackedEntries({ repoRoot: repoRoot.value });

    expect(trackedListing).toEqual({
      outcome: "ok",
      value: [
        { kind: "file", path: "c.ts" },
        { kind: "file", path: "src/a.ts" },
      ],
    });
  });

  it("lists each name Hone can't hold as unheld, beside the files it can", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const trackedListing = gitOver(
      vi.fn<GitSpawn>().mockReturnValue({
        ...EXITED_WITH_LISTING,
        stdout: "a.ts\0../first.ts\0src/z\uDCFF.ts\0src/\uFFFD.ts\0",
      }),
    ).trackedEntries({ repoRoot: repoRoot.value });

    expect(trackedListing).toEqual({
      outcome: "ok",
      value: [
        { kind: "file", path: "a.ts" },
        { kind: "unheld", name: "../first.ts" },
        { kind: "unheld", name: "src/z\uDCFF.ts" },
        { kind: "file", path: "src/\uFFFD.ts" },
      ],
    });
  });

  it("lists no paths for empty output", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const trackedListing = gitOver(vi.fn<GitSpawn>().mockReturnValue(EXITED_EMPTY)).trackedEntries({
      repoRoot: repoRoot.value,
    });

    expect(trackedListing).toEqual({ outcome: "ok", value: [] });
  });

  it("returns git-failed carrying stderr when git exits non-zero", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const trackedListing = gitOver(
      vi.fn<GitSpawn>().mockReturnValue(EXITED_NOT_A_REPOSITORY),
    ).trackedEntries({ repoRoot: repoRoot.value });

    expect(trackedListing).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git -C /repo ls-files -z",
        fault: { kind: "parser-text", parser: "git", text: "fatal: not a git repository" },
      },
    });
  });

  it("returns git-failed carrying the error when git could not run to completion", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const trackedListing = gitOver(
      vi.fn<GitSpawn>().mockReturnValue(ERRORED_ON_BUFFER),
    ).trackedEntries({ repoRoot: repoRoot.value });

    expect(trackedListing).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git -C /repo ls-files -z",
        fault: {
          kind: "run-failed",
          failure: { kind: "output-limit-exceeded", stdout: "", stderr: "" },
        },
      },
    });
  });
});

describe("createGitPort entriesNotInGit", () => {
  it("lists the files git neither tracks nor ignores, using option-safe arguments", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue({ ...EXITED_EMPTY, stdout: "src/new.ts\0" });

    const listing = gitOver(spawn).entriesNotInGit({ repoRoot: repoRoot.value });

    expect(listing).toEqual({ outcome: "ok", value: [{ kind: "file", path: "src/new.ts" }] });
    expect(spawn).toHaveBeenCalledExactlyOnceWith({
      file: "git",
      arguments: ["-C", "/repo", "ls-files", "--others", "--exclude-standard", "-z"],
      maxBuffer: 256 * 1024 * 1024,
      environment: { PATH: "/usr/bin", HOME: "/home/someone" },
    });
  });

  it.each([
    { entry: "a folder holding its own repository", name: "vendor/clone/" },
    { entry: "the macOS folder icon file", name: "Icon\r" },
    { entry: "a file name with a backslash", name: "src/a\\b.ts" },
    { entry: "a name that was not UTF-8", name: "src/z\uDCFF.ts" },
    { entry: "a name outside the repository", name: "../outside.ts" },
  ])("keeps $entry as a raw name Hone can't hold as a path", ({ name }) => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValue({ ...EXITED_EMPTY, stdout: `src/new.ts\0${name}\0` });

    const listing = gitOver(spawn).entriesNotInGit({ repoRoot: repoRoot.value });

    expect(listing).toEqual({
      outcome: "ok",
      value: [
        { kind: "file", path: "src/new.ts" },
        { kind: "unheld", name },
      ],
    });
  });

  it("returns git-failed when git cannot list them", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const listing = gitOver(
      vi.fn<GitSpawn>().mockReturnValue(EXITED_NOT_A_REPOSITORY),
    ).entriesNotInGit({ repoRoot: repoRoot.value });

    expect(listing).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git -C /repo ls-files --others --exclude-standard -z",
        fault: { kind: "parser-text", parser: "git", text: "fatal: not a git repository" },
      },
    });
  });
});

describe("createGitPort changedSince", () => {
  it("diffs the commits since the base with --end-of-options before the range", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");

    const spawn = vi.fn<GitSpawn>().mockReturnValue(EXITED_EMPTY);

    const changed = gitOver(spawn).changedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect({ changed, asked: spawn.mock.calls }).toEqual({
      changed: { outcome: "ok", value: [] },
      asked: [
        [
          {
            file: "git",
            arguments: [
              "-C",
              "/repo",
              "diff",
              "--name-only",
              "--relative",
              "-z",
              "--end-of-options",
              "cccccccccccccccccccccccccccccccccccccccc..HEAD",
            ],
            maxBuffer: 256 * 1024 * 1024,
            environment: { PATH: "/usr/bin", HOME: "/home/someone" },
          },
        ],
        [
          {
            file: "git",
            arguments: ["-C", "/repo", "diff", "--name-only", "--relative", "-z", "HEAD"],
            maxBuffer: 256 * 1024 * 1024,
            environment: { PATH: "/usr/bin", HOME: "/home/someone" },
          },
        ],
        [
          {
            file: "git",
            arguments: ["-C", "/repo", "ls-files", "--others", "--exclude-standard", "-z"],
            maxBuffer: 256 * 1024 * 1024,
            environment: { PATH: "/usr/bin", HOME: "/home/someone" },
          },
        ],
      ],
    });
  });

  it("unites committed, uncommitted and untracked paths in first-encounter order", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");

    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: "z.ts\0shared.ts\0" })
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: "shared.ts\0a.ts\0" })
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: "a.ts\0z.ts\0untracked.ts\0" });

    const changedListing = gitOver(spawn).changedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect(changedListing).toEqual({
      outcome: "ok",
      value: ["z.ts", "shared.ts", "a.ts", "untracked.ts"],
    });
    expect(spawn).toHaveBeenCalledTimes(3);
    expect(spawn).toHaveBeenNthCalledWith(3, {
      file: "git",
      arguments: ["-C", "/repo", "ls-files", "--others", "--exclude-standard", "-z"],
      maxBuffer: 268435456,
      environment: { PATH: "/usr/bin", HOME: "/home/someone" },
    });
  });

  it("lists a path in both diffs once", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");

    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: "a.ts\0c.ts\0" })
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: "c.ts\0b.ts\0" })
      .mockReturnValueOnce(EXITED_EMPTY);

    const changedListing = gitOver(spawn).changedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect(changedListing).toHaveProperty("value.length", 3);
  });

  it("returns git-failed when the committed diff fails", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");

    const changedListing = gitOver(
      vi
        .fn<GitSpawn>()
        .mockReturnValueOnce(EXITED_NOT_A_REPOSITORY)
        .mockReturnValueOnce(EXITED_EMPTY),
    ).changedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect(changedListing).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command:
          "git -C /repo diff --name-only --relative -z --end-of-options cccccccccccccccccccccccccccccccccccccccc..HEAD",
        fault: { kind: "parser-text", parser: "git", text: "fatal: not a git repository" },
      },
    });
  });

  it("fails without returning a successful prefix when the untracked operation cannot complete", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");

    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValueOnce(EXITED_WITH_LISTING)
      .mockReturnValueOnce(EXITED_EMPTY)
      .mockReturnValueOnce(ERRORED_ON_BUFFER);

    const changedListing = gitOver(spawn).changedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect(changedListing).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git -C /repo ls-files --others --exclude-standard -z",
        fault: {
          kind: "run-failed",
          failure: { kind: "output-limit-exceeded", stdout: "", stderr: "" },
        },
      },
    });
    expect(spawn).toHaveBeenCalledTimes(3);
  });

  it.each([
    { entry: "a folder holding its own repository", name: "vendor/clone/" },
    { entry: "the macOS folder icon file", name: "Icon\r" },
    { entry: "a file name with a backslash", name: "src/a\\b.ts" },
    { entry: "a name that was not UTF-8", name: "src/z\uDCFF.ts" },
    { entry: "a name outside the repository", name: "../outside.ts" },
  ])("leaves out $entry when git does not track it, making no path from it", ({ name }) => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValueOnce(EXITED_WITH_LISTING)
      .mockReturnValueOnce(EXITED_EMPTY)
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: `new.ts\0${name}\0` });

    const changedListing = gitOver(spawn).changedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect(changedListing).toEqual({ outcome: "ok", value: ["c.ts", "src/a.ts", "new.ts"] });
  });

  it.each([
    {
      change: "committed since the base",
      committed: "c.ts\0../outside.ts\0src/z\uDCFF.ts\0",
      uncommitted: "",
    },
    {
      change: "not yet committed",
      committed: "c.ts\0",
      uncommitted: "../outside.ts\0src/z\uDCFF.ts\0",
    },
  ])("leaves out a change $change whose name Hone can't hold", (row) => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: row.committed })
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: row.uncommitted })
      .mockReturnValueOnce(EXITED_EMPTY);

    const changedListing = gitOver(spawn).changedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect(changedListing).toEqual({ outcome: "ok", value: ["c.ts"] });
  });
});

const CONTENT_FILE = "src/example.ts";

describe("createGitPort textInBase", () => {
  it("reads the file's text at the selected commit using option-safe arguments", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const contentFile = createRepoPath(CONTENT_FILE);
    assert(contentFile.outcome === "ok");
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(commit.outcome === "ok");

    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: "src/example.ts\0" })
      .mockReturnValueOnce({ ...EXITED_EMPTY, stdout: "export const example = 1;\n" });

    const reading = gitOver(spawn).textInBase({
      repoRoot: repoRoot.value,
      commit: commit.value,
      file: contentFile.value,
    });

    expect(reading).toEqual({
      outcome: "ok",
      value: { presence: "present-in-base", text: "export const example = 1;\n" },
    });
    expect(spawn.mock.calls).toEqual([
      [
        {
          file: "git",
          arguments: [
            "-C",
            "/repo",
            "ls-tree",
            "-z",
            "--name-only",
            "--end-of-options",
            "cccccccccccccccccccccccccccccccccccccccc",
            "src/example.ts",
          ],
          maxBuffer: 268435456,
          environment: { PATH: "/usr/bin", HOME: "/home/someone" },
        },
      ],
      [
        {
          file: "git",
          arguments: [
            "-C",
            "/repo",
            "cat-file",
            "blob",
            "--end-of-options",
            `cccccccccccccccccccccccccccccccccccccccc:./src/example.ts`,
          ],
          maxBuffer: 268435456,
          environment: { PATH: "/usr/bin", HOME: "/home/someone" },
        },
      ],
    ]);
  });

  it("is absent without reading a blob when the selected tree does not list the file", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const contentFile = createRepoPath(CONTENT_FILE);
    assert(contentFile.outcome === "ok");
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(commit.outcome === "ok");

    const spawn = vi.fn<GitSpawn>().mockReturnValueOnce(EXITED_EMPTY);

    const reading = gitOver(spawn).textInBase({
      repoRoot: repoRoot.value,
      commit: commit.value,
      file: contentFile.value,
    });

    expect(reading).toEqual({ outcome: "ok", value: { presence: "absent-from-base" } });
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it("preserves an invalid selected base as GitFailure rather than absent text", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const contentFile = createRepoPath(CONTENT_FILE);
    assert(contentFile.outcome === "ok");
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(commit.outcome === "ok");

    const spawn = vi.fn<GitSpawn>().mockReturnValueOnce({
      ...EXITED_NOT_A_REPOSITORY,
      stderr: "fatal: not a valid object name missing-base",
    });

    const reading = gitOver(spawn).textInBase({
      repoRoot: repoRoot.value,
      commit: commit.value,
      file: contentFile.value,
    });

    expect(reading).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: `git -C /repo ls-tree -z --name-only --end-of-options cccccccccccccccccccccccccccccccccccccccc src/example.ts`,
        fault: {
          kind: "parser-text",
          parser: "git",
          text: "fatal: not a valid object name missing-base",
        },
      },
    });
  });
});

describe("createGitPort renamedSince", () => {
  it("diffs the base commit with the worktree, as changedSince does, with rename detection and option-safe arguments", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");

    const spawn = vi.fn<GitSpawn>().mockReturnValue(EXITED_EMPTY);

    const renames = gitOver(spawn).renamedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect({ renames, calls: spawn.mock.calls }).toEqual({
      renames: { outcome: "ok", value: new Map() },
      calls: [
        [
          {
            file: "git",
            arguments: [
              "-C",
              "/repo",
              "diff",
              "--name-status",
              "--relative",
              "-M",
              "-z",
              "--end-of-options",
              "cccccccccccccccccccccccccccccccccccccccc",
            ],
            maxBuffer: 268435456,
            environment: { PATH: "/usr/bin", HOME: "/home/someone" },
          },
        ],
      ],
    });
  });

  it("maps each renamed path to its path at the base, unchanged only at a 100 score, passing over every other change", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");

    const renames = gitOver(
      vi.fn<GitSpawn>().mockReturnValue({
        ...EXITED_EMPTY,
        stdout:
          "M\0src/kept.ts\0R100\0src/old.ts\0src/moved/old.ts\0A\0src/added.ts\0D\0src/gone.ts\0R087\0lib/a.ts\0lib/b.ts\0",
      }),
    ).renamedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect(renames).toEqual({
      outcome: "ok",
      value: new Map([
        ["src/moved/old.ts", { basePath: "src/old.ts", content: "unchanged" }],
        ["lib/b.ts", { basePath: "lib/a.ts", content: "edited" }],
      ]),
    });
  });

  it.each([
    { side: "old", stdout: "R100\0src/z\uDCFF.ts\0src/good.ts\0R100\0src/a.ts\0src/b.ts\0" },
    { side: "new", stdout: "R100\0src/good.ts\0../outside.ts\0R100\0src/a.ts\0src/b.ts\0" },
  ])("leaves out a rename whose $side name Hone can't hold", ({ stdout }) => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");

    const renames = gitOver(
      vi.fn<GitSpawn>().mockReturnValue({ ...EXITED_EMPTY, stdout }),
    ).renamedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect(renames).toEqual({
      outcome: "ok",
      value: new Map([["src/b.ts", { basePath: "src/a.ts", content: "unchanged" }]]),
    });
  });

  it("refuses a rename missing its new path rather than mapping part of it", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");

    const renames = gitOver(
      vi.fn<GitSpawn>().mockReturnValue({ ...EXITED_EMPTY, stdout: "R100\0src/old.ts\0" }),
    ).renamedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect(renames).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: `git -C /repo diff --name-status --relative -M -z --end-of-options cccccccccccccccccccccccccccccccccccccccc`,
        fault: { kind: "rename-listing-incomplete" },
      },
    });
  });

  it("preserves an invalid selected base as GitFailure rather than no renames", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const sinceCommit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(sinceCommit.outcome === "ok");

    const renames = gitOver(
      vi.fn<GitSpawn>().mockReturnValue({
        ...EXITED_NOT_A_REPOSITORY,
        stderr: "fatal: bad revision 'missing-base'",
      }),
    ).renamedSince({
      repoRoot: repoRoot.value,
      since: sinceCommit.value,
    });

    expect(renames).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: `git -C /repo diff --name-status --relative -M -z --end-of-options cccccccccccccccccccccccccccccccccccccccc`,
        fault: { kind: "parser-text", parser: "git", text: "fatal: bad revision 'missing-base'" },
      },
    });
  });
});

describe("createGitTreePort pathsAt", () => {
  it("lists every path at the commit with option-safe arguments", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(commit.outcome === "ok");

    const spawn = vi.fn<GitSpawn>().mockReturnValue(EXITED_WITH_LISTING);

    const listing = createGitTreePort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT }).pathsAt({
      repoRoot: repoRoot.value,
      commit: commit.value,
    });

    expect({ listing, calls: spawn.mock.calls }).toEqual({
      listing: { outcome: "ok", value: ["c.ts", "src/a.ts"] },
      calls: [
        [
          {
            ...GIT_EXECUTION,
            arguments: [
              "-C",
              "/repo",
              "ls-tree",
              "-r",
              "-z",
              "--name-only",
              "--end-of-options",
              "cccccccccccccccccccccccccccccccccccccccc",
            ],
          },
        ],
      ],
    });
  });

  it("leaves out a name at the commit that Hone can't hold", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(commit.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValue({ ...EXITED_EMPTY, stdout: "c.ts\0src/z\uDCFF.ts\0src/a.ts\0" });

    const listing = createGitTreePort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT }).pathsAt({
      repoRoot: repoRoot.value,
      commit: commit.value,
    });

    expect(listing).toEqual({ outcome: "ok", value: ["c.ts", "src/a.ts"] });
  });

  it("hands git the ambient environment without the repository location", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(commit.outcome === "ok");

    const treeSpawn = vi.fn<GitSpawn>().mockReturnValue(EXITED_EMPTY);

    createGitTreePort({ spawn: treeSpawn, ambientEnvironment: AMBIENT_ENVIRONMENT }).pathsAt({
      repoRoot: repoRoot.value,
      commit: commit.value,
    });

    expect(treeSpawn).toHaveBeenCalledWith({
      ...GIT_EXECUTION,
      arguments: [
        "-C",
        "/repo",
        "ls-tree",
        "-r",
        "-z",
        "--name-only",
        "--end-of-options",
        "cccccccccccccccccccccccccccccccccccccccc",
      ],
    });
  });

  it("returns git-failed carrying stderr when git cannot read the revision", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    assert(commit.outcome === "ok");

    const listing = createGitTreePort({
      spawn: vi.fn<GitSpawn>().mockReturnValue({
        ...EXITED_NOT_A_REPOSITORY,
        stderr: "fatal: Not a valid object name nope",
      }),
      ambientEnvironment: {},
    }).pathsAt({
      repoRoot: repoRoot.value,
      commit: commit.value,
    });

    expect(listing).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: `git -C /repo ls-tree -r -z --name-only --end-of-options cccccccccccccccccccccccccccccccccccccccc`,
        fault: { kind: "parser-text", parser: "git", text: "fatal: Not a valid object name nope" },
      },
    });
  });
});

describe("createGitHistoryPort mergedTags", () => {
  it("lists the tags matching the pattern that are merged into HEAD, one per line", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValue({ ...EXITED_EMPTY, stdout: "v0.1.0-pre.1\nv0.1.0-pre.2\n" });

    const tags = createGitHistoryPort({
      spawn,
      ambientEnvironment: AMBIENT_ENVIRONMENT,
    }).mergedTags({ repoRoot: repoRoot.value, pattern: "v*" });

    expect(tags).toEqual({ outcome: "ok", value: ["v0.1.0-pre.1", "v0.1.0-pre.2"] });
    expect(spawn).toHaveBeenCalledWith({
      ...GIT_EXECUTION,
      arguments: ["-C", "/repo", "tag", "--list", "--merged", "HEAD", "v*"],
    });
  });

  it("returns git-failed carrying stderr when git exits non-zero", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const tags = createGitHistoryPort({
      spawn: vi.fn<GitSpawn>().mockReturnValue(EXITED_NOT_A_REPOSITORY),
      ambientEnvironment: AMBIENT_ENVIRONMENT,
    }).mergedTags({
      repoRoot: repoRoot.value,
      pattern: "v*",
    });

    expect(tags).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git -C /repo tag --list --merged HEAD v*",
        fault: { kind: "parser-text", parser: "git", text: "fatal: not a git repository" },
      },
    });
  });
});

describe("createGitHistoryPort commitsAfter", () => {
  it("lists every commit after the revision up to HEAD, oldest first, with its parent count and its message without trailing newlines", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue({
      ...EXITED_EMPTY,
      stdout:
        "aaa\nfix: one (#1)\n\0aaa bbb\nMerge branch 'main'\n\0ccc\nfeat: two (#2)\n\nBREAKING CHANGE: renamed\n\0",
    });

    const commits = createGitHistoryPort({
      spawn,
      ambientEnvironment: AMBIENT_ENVIRONMENT,
    }).commitsAfter({ repoRoot: repoRoot.value, revision: "v0.1.0-pre.3" });

    expect(commits).toEqual({
      outcome: "ok",
      value: [
        { parentCount: 1, message: "fix: one (#1)" },
        { parentCount: 2, message: "Merge branch 'main'" },
        { parentCount: 1, message: "feat: two (#2)\n\nBREAKING CHANGE: renamed" },
      ],
    });
    expect(spawn).toHaveBeenCalledWith({
      ...GIT_EXECUTION,
      arguments: [
        "-C",
        "/repo",
        "log",
        "--reverse",
        "-z",
        "--format=%P%n%B",
        "--end-of-options",
        "v0.1.0-pre.3..HEAD",
      ],
    });
  });

  it("counts no parents for a root commit", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const commits = createGitHistoryPort({
      spawn: vi.fn<GitSpawn>().mockReturnValue({ ...EXITED_EMPTY, stdout: "\nfeat: start\n\0" }),
      ambientEnvironment: AMBIENT_ENVIRONMENT,
    }).commitsAfter({ repoRoot: repoRoot.value, revision: "v0.1.0-pre.3" });

    expect(commits).toEqual({ outcome: "ok", value: [{ parentCount: 0, message: "feat: start" }] });
  });

  it("lists no commits for empty output", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const commits = createGitHistoryPort({
      spawn: vi.fn<GitSpawn>().mockReturnValue(EXITED_EMPTY),
      ambientEnvironment: AMBIENT_ENVIRONMENT,
    }).commitsAfter({
      repoRoot: repoRoot.value,
      revision: "v0.1.0-pre.3",
    });

    expect(commits).toEqual({ outcome: "ok", value: [] });
  });

  it("returns git-failed with the spawn's fault when git cannot run", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");

    const commits = createGitHistoryPort({
      spawn: vi.fn<GitSpawn>().mockReturnValue(ERRORED_ON_BUFFER),
      ambientEnvironment: AMBIENT_ENVIRONMENT,
    }).commitsAfter({
      repoRoot: repoRoot.value,
      revision: "v0.1.0-pre.3",
    });

    expect(commits).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command:
          "git -C /repo log --reverse -z --format=%P%n%B --end-of-options v0.1.0-pre.3..HEAD",
        fault: {
          kind: "run-failed",
          failure: { kind: "output-limit-exceeded", stdout: "", stderr: "" },
        },
      },
    });
  });
});

describe("createEnvironmentOutsideRepository", () => {
  it("keeps every variable except those that name a repository location", () => {
    const ambientEnvironment = {
      GIT_DIR: "/elsewhere/.git",
      GIT_WORK_TREE: "/elsewhere",
      GIT_INDEX_FILE: "/elsewhere/.git/index",
      PATH: "/usr/bin",
      HOME: "/home/someone",
    };

    const environment = createEnvironmentOutsideRepository({ ambientEnvironment });

    expect(environment).toEqual({ PATH: "/usr/bin", HOME: "/home/someone" });
  });
});

describe("createEnvironmentWithoutGitVariables", () => {
  it("keeps every variable except those whose name starts with GIT_", () => {
    const ambientEnvironment = {
      GIT_DIR: "/elsewhere/.git",
      GIT_AUTHOR_NAME: "someone",
      GIT_CONFIG_GLOBAL: "/home/someone/.gitconfig",
      PATH: "/usr/bin",
      HOME: "/home/someone",
    };

    const environment = createEnvironmentWithoutGitVariables({ ambientEnvironment });

    expect(environment).toEqual({ PATH: "/usr/bin", HOME: "/home/someone" });
  });
});

describe("createGitExecutionPolicy", () => {
  it("runs git outside any ambient repository, on the index file it is given", () => {
    const policy = createGitExecutionPolicy({ indexFile: "/repo/.git/speed-index" });

    const environment = policy.environment({
      ambient: { GIT_DIR: "/elsewhere/.git", GIT_INDEX_FILE: "/elsewhere/index", PATH: "/usr/bin" },
    });

    expect({ executable: policy.executable, environment }).toEqual({
      executable: "git",
      environment: { PATH: "/usr/bin", GIT_INDEX_FILE: "/repo/.git/speed-index" },
    });
  });
});

describe("createGitChangeHistoryPort readDepth", () => {
  it("reads a shallow clone as shallow", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue({ ...EXITED_EMPTY, stdout: "true\n" });
    const history = createGitChangeHistoryPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const depth = history.readDepth({ repoRoot: repoRoot.value });

    expect(depth).toEqual({ outcome: "ok", value: "shallow" });
    expect(spawn).toHaveBeenCalledWith({
      ...GIT_EXECUTION,
      arguments: ["-C", "/repo", "rev-parse", "--is-shallow-repository"],
    });
  });

  it("reads a full clone as complete", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue({ ...EXITED_EMPTY, stdout: "false\n" });
    const history = createGitChangeHistoryPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const depth = history.readDepth({ repoRoot: repoRoot.value });

    expect(depth).toEqual({ outcome: "ok", value: "complete" });
  });

  it("refuses an answer that is neither", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValue({ ...EXITED_EMPTY, stdout: "--is-shallow-repository\n" });
    const history = createGitChangeHistoryPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const depth = history.readDepth({ repoRoot: repoRoot.value });

    expect(depth).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git -C /repo rev-parse --is-shallow-repository",
        fault: { kind: "shallow-answer-unknown", answer: "--is-shallow-repository" },
      },
    });
  });
});

describe("createGitChangeHistoryPort readCommits", () => {
  it("lists every commit to HEAD with its changed paths, renames detected, under the request's root", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    const pack = createRepoPath("src/pack.ts");
    assert(repoRoot.outcome === "ok");
    assert(commit.outcome === "ok");
    assert(pack.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValue({ ...EXITED_EMPTY, stdout: `commit ${commit.value}\0\nM\0src/pack.ts\0` });
    const history = createGitChangeHistoryPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const commits = history.readCommits({ repoRoot: repoRoot.value });

    expect(commits).toEqual({
      outcome: "ok",
      value: [{ commit: commit.value, changes: [{ kind: "changed", path: pack.value }] }],
    });
    expect(spawn).toHaveBeenCalledWith({
      ...GIT_EXECUTION,
      arguments: [
        "-C",
        "/repo",
        "log",
        "-z",
        "--name-status",
        "-M",
        "--relative",
        "--format=commit %H",
        "--end-of-options",
        "HEAD",
      ],
    });
  });

  it("returns git-failed naming the command when the listing is incomplete", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue({ ...EXITED_EMPTY, stdout: "M\0src/pack.ts" });
    const history = createGitChangeHistoryPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const commits = history.readCommits({ repoRoot: repoRoot.value });

    expect(commits).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command:
          "git -C /repo log -z --name-status -M --relative --format=commit %H --end-of-options HEAD",
        fault: { kind: "history-listing-incomplete" },
      },
    });
  });

  it("returns git-failed carrying stderr when git exits non-zero", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue(EXITED_NOT_A_REPOSITORY);
    const history = createGitChangeHistoryPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const commits = history.readCommits({ repoRoot: repoRoot.value });

    expect(commits).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command:
          "git -C /repo log -z --name-status -M --relative --format=commit %H --end-of-options HEAD",
        fault: { kind: "parser-text", parser: "git", text: "fatal: not a git repository" },
      },
    });
  });
});

describe("createGitChangeHistoryPort readAddedLines", () => {
  it("shows one commit's change to a path with no context, as literal pathspecs after the options", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    const pack = createRepoPath("src/pack.ts");
    assert(repoRoot.outcome === "ok");
    assert(commit.outcome === "ok");
    assert(pack.outcome === "ok");
    const spawn = vi
      .fn<GitSpawn>()
      .mockReturnValue({ ...EXITED_EMPTY, stdout: "@@ -1 +1 @@\n-old\n+new\n" });
    const history = createGitChangeHistoryPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const addedLines = history.readAddedLines({
      repoRoot: repoRoot.value,
      commit: commit.value,
      change: { kind: "changed", path: pack.value },
    });

    expect(addedLines).toEqual({ outcome: "ok", value: [{ line: 1, text: "new" }] });
    expect(spawn).toHaveBeenCalledWith({
      ...GIT_EXECUTION,
      arguments: [
        "-C",
        "/repo",
        "show",
        "--format=",
        "--no-color",
        "--no-ext-diff",
        "--unified=0",
        "--inter-hunk-context=0",
        "-M",
        "--relative",
        "--end-of-options",
        "cccccccccccccccccccccccccccccccccccccccc",
        "--",
        ":(literal)src/pack.ts",
      ],
    });
  });

  it("names both paths of a rename, so git diffs the renamed file against its older path", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    const cart = createRepoPath("src/cart.ts");
    const basket = createRepoPath("src/basket.ts");
    assert(repoRoot.outcome === "ok");
    assert(commit.outcome === "ok");
    assert(cart.outcome === "ok");
    assert(basket.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue(EXITED_EMPTY);
    const history = createGitChangeHistoryPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const addedLines = history.readAddedLines({
      repoRoot: repoRoot.value,
      commit: commit.value,
      change: { kind: "renamed", from: cart.value, to: basket.value },
    });

    expect(addedLines).toEqual({ outcome: "ok", value: [] });
    expect(spawn).toHaveBeenCalledWith({
      ...GIT_EXECUTION,
      arguments: [
        "-C",
        "/repo",
        "show",
        "--format=",
        "--no-color",
        "--no-ext-diff",
        "--unified=0",
        "--inter-hunk-context=0",
        "-M",
        "--relative",
        "--end-of-options",
        "cccccccccccccccccccccccccccccccccccccccc",
        "--",
        ":(literal)src/cart.ts",
        ":(literal)src/basket.ts",
      ],
    });
  });

  it("returns git-failed carrying stderr when git exits non-zero", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    const commit = createCommit("cccccccccccccccccccccccccccccccccccccccc");
    const pack = createRepoPath("src/pack.ts");
    assert(repoRoot.outcome === "ok");
    assert(commit.outcome === "ok");
    assert(pack.outcome === "ok");
    const spawn = vi.fn<GitSpawn>().mockReturnValue(EXITED_NOT_A_REPOSITORY);
    const history = createGitChangeHistoryPort({ spawn, ambientEnvironment: AMBIENT_ENVIRONMENT });

    const addedLines = history.readAddedLines({
      repoRoot: repoRoot.value,
      commit: commit.value,
      change: { kind: "changed", path: pack.value },
    });

    expect(addedLines).toEqual({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command:
          "git -C /repo show --format= --no-color --no-ext-diff --unified=0 --inter-hunk-context=0 -M --relative --end-of-options cccccccccccccccccccccccccccccccccccccccc -- :(literal)src/pack.ts",
        fault: { kind: "parser-text", parser: "git", text: "fatal: not a git repository" },
      },
    });
  });
});
