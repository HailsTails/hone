import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import type { ExecutionPort } from "../../src/infrastructure/node/process/execution-port.ts";
import {
  createBaselineCheckoutPort,
  createTargetCopyPort,
  createTargetTreePort,
} from "./git-adapter.ts";

describe("createBaselineCheckoutPort read", () => {
  it("names the revision's checkout after its commit, beside the repository's other worktrees", () => {
    const roots = everyOk({
      entries: ["/work/hone/.claude/worktrees/feature"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [featureWorktree] = roots.value;

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: { status: 0, stdout: "31098fa5\n", stderr: "" },
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { status: 0, stdout: "/work/hone/.git\n", stderr: "" },
      });
    const checkouts = createBaselineCheckoutPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      repository: featureWorktree,
    });

    const directory = checkouts.read({ revision: "origin/main" });

    expect({ directory, git: run.mock.calls }).toEqual({
      directory: { outcome: "ok", value: "/work/hone/.claude/worktrees/baseline-31098fa5" },
      git: [
        [
          {
            arguments: ["rev-parse", "--verify", "--short", "origin/main^{commit}"],
            cwd: "/work/hone/.claude/worktrees/feature",
          },
        ],
        [
          {
            arguments: ["rev-parse", "--path-format=absolute", "--git-common-dir"],
            cwd: "/work/hone/.claude/worktrees/feature",
          },
        ],
      ],
    });
  });

  it("carries git's status and output when the revision names no commit", () => {
    const roots = everyOk({ entries: ["/work/hone"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [honeRoot] = roots.value;

    const run = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValueOnce({
      outcome: "ok",
      value: { status: 128, stdout: "", stderr: "fatal: Needed a single revision\n" },
    });
    const checkouts = createBaselineCheckoutPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      repository: honeRoot,
    });

    const directory = checkouts.read({ revision: "nowhere" });

    expect(directory).toEqual({
      outcome: "failed",
      error: {
        kind: "baseline-unchecked-out",
        command: { kind: "exited", status: 128, output: "fatal: Needed a single revision\n" },
      },
    });
  });
});

describe("createBaselineCheckoutPort write", () => {
  it("adds a detached worktree of the revision", () => {
    const roots = everyOk({
      entries: ["/work/hone", "/work/hone/.claude/worktrees/baseline-31098fa5"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [honeRoot, baselineCheckout] = roots.value;

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: { status: 0, stdout: "worktree /work/hone\0HEAD abc\0\0", stderr: "" },
      })
      .mockReturnValueOnce({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const checkouts = createBaselineCheckoutPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      repository: honeRoot,
    });

    const written = checkouts.write({ revision: "origin/main", directory: baselineCheckout });

    expect({ written, git: run.mock.calls }).toEqual({
      written: { outcome: "ok", value: null },
      git: [
        [{ arguments: ["worktree", "list", "--porcelain", "-z"], cwd: "/work/hone" }],
        [
          {
            arguments: [
              "worktree",
              "add",
              "--detach",
              "/work/hone/.claude/worktrees/baseline-31098fa5",
              "origin/main",
            ],
            cwd: "/work/hone",
          },
        ],
      ],
    });
  });
});

describe("createBaselineCheckoutPort remove", () => {
  it("removes the worktree through git", () => {
    const roots = everyOk({
      entries: ["/work/hone", "/work/hone/.claude/worktrees/baseline-31098fa5"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [honeRoot, baselineCheckout] = roots.value;

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const checkouts = createBaselineCheckoutPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      repository: honeRoot,
    });

    const removed = checkouts.remove({ directory: baselineCheckout });

    expect({ removed, git: run.mock.calls }).toEqual({
      removed: { outcome: "ok", value: null },
      git: [
        [
          {
            arguments: [
              "worktree",
              "remove",
              "--force",
              "/work/hone/.claude/worktrees/baseline-31098fa5",
            ],
            cwd: "/work/hone",
          },
        ],
      ],
    });
  });

  it("is done when git refuses a worktree it no longer registers", () => {
    const roots = everyOk({
      entries: ["/work/hone", "/work/hone/.claude/worktrees/baseline-31098fa5"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [honeRoot, baselineCheckout] = roots.value;

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: { status: 128, stdout: "", stderr: "fatal: is not a working tree\n" },
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { status: 0, stdout: "worktree /work/hone\0HEAD abc\0\0", stderr: "" },
      });
    const checkouts = createBaselineCheckoutPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      repository: honeRoot,
    });

    const removed = checkouts.remove({ directory: baselineCheckout });

    expect({ removed, git: run.mock.calls }).toEqual({
      removed: { outcome: "ok", value: null },
      git: [
        [
          {
            arguments: [
              "worktree",
              "remove",
              "--force",
              "/work/hone/.claude/worktrees/baseline-31098fa5",
            ],
            cwd: "/work/hone",
          },
        ],
        [{ arguments: ["worktree", "list", "--porcelain", "-z"], cwd: "/work/hone" }],
      ],
    });
  });

  it("keeps git's refusal for a registered path with a newline and trailing space", () => {
    const roots = everyOk({
      entries: ["/work/hone", "/work/hone/.claude/worktrees/baseline-\n31098fa5 "] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [honeRoot, lockedCheckout] = roots.value;

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: { status: 128, stdout: "", stderr: "fatal: locked\n" },
      })
      .mockReturnValueOnce({
        outcome: "ok",
        value: {
          status: 0,
          stdout:
            "worktree /work/hone\0HEAD abc\0\0worktree /work/hone/.claude/worktrees/baseline-\n31098fa5 \0HEAD def\0detached\0locked\0\0",
          stderr: "",
        },
      });
    const checkouts = createBaselineCheckoutPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      repository: honeRoot,
    });

    const removed = checkouts.remove({ directory: lockedCheckout });

    expect(removed).toEqual({
      outcome: "failed",
      error: {
        kind: "baseline-unremoved",
        directory: "/work/hone/.claude/worktrees/baseline-\n31098fa5 ",
        command: { kind: "exited", status: 128, output: "fatal: locked\n" },
      },
    });
  });

  it("fails with git's refusal when the registrations cannot be read", () => {
    const roots = everyOk({
      entries: ["/work/hone", "/work/hone/.claude/worktrees/baseline-31098fa5"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [honeRoot, baselineCheckout] = roots.value;

    const run = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "ok",
      value: { status: 128, stdout: "", stderr: "fatal: busy\n" },
    });
    const checkouts = createBaselineCheckoutPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      repository: honeRoot,
    });

    const removed = checkouts.remove({ directory: baselineCheckout });

    expect(removed).toEqual({
      outcome: "failed",
      error: {
        kind: "baseline-unremoved",
        directory: "/work/hone/.claude/worktrees/baseline-31098fa5",
        command: { kind: "exited", status: 128, output: "fatal: busy\n" },
      },
    });
  });
});

describe("createTargetCopyPort read", () => {
  it("names the side's install beside the target's other worktrees", () => {
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const run = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "ok",
      value: { status: 0, stdout: "/work/large-repo/.git\n", stderr: "" },
    });
    const copies = createTargetCopyPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const directory = copies.read({ repo: targetRoot, place: { kind: "install", side: "head" } });

    expect({ directory, git: run.mock.calls }).toEqual({
      directory: { outcome: "ok", value: "/work/large-repo/.claude/worktrees/hone-speed-head" },
      git: [
        [
          {
            arguments: ["rev-parse", "--path-format=absolute", "--git-common-dir"],
            cwd: "/work/large-repo",
          },
        ],
      ],
    });
  });

  it("carries the launch detail when git cannot start", () => {
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const run = vi.fn<ExecutionPort<"captured", "none">["run"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "launch-failed",
        detail: "spawn git ENOENT",
        stdout: "",
        stderr: "",
        code: "ENOENT",
        signal: undefined,
      },
    });
    const copies = createTargetCopyPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const directory = copies.read({
      repo: targetRoot,
      place: { kind: "install", side: "baseline" },
    });

    expect(directory).toEqual({
      outcome: "failed",
      error: {
        kind: "target-uncopied",
        command: { kind: "unlaunched", detail: "spawn git ENOENT" },
      },
    });
  });
});

describe("createTargetCopyPort write", () => {
  it("adds a detached worktree of the target's HEAD", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/large-repo/.claude/worktrees/hone-speed-head"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, headSampleRoot] = roots.value;

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const copies = createTargetCopyPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const written = copies.write({ repo: targetRoot, directory: headSampleRoot });

    expect({ written, git: run.mock.calls }).toEqual({
      written: { outcome: "ok", value: null },
      git: [
        [
          {
            arguments: [
              "worktree",
              "add",
              "--detach",
              "/work/large-repo/.claude/worktrees/hone-speed-head",
              "HEAD",
            ],
            cwd: "/work/large-repo",
          },
        ],
      ],
    });
  });
});

describe("createTargetCopyPort remove", () => {
  it("removes the copy through the target repository", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/large-repo/.claude/worktrees/hone-speed-head"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, headSampleRoot] = roots.value;

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const copies = createTargetCopyPort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const removed = copies.remove({ repo: targetRoot, directory: headSampleRoot });

    expect({ removed, git: run.mock.calls }).toEqual({
      removed: { outcome: "ok", value: null },
      git: [
        [
          {
            arguments: [
              "worktree",
              "remove",
              "--force",
              "/work/large-repo/.claude/worktrees/hone-speed-head",
            ],
            cwd: "/work/large-repo",
          },
        ],
      ],
    });
  });
});

describe("createTargetTreePort read", () => {
  it("writes the target's working state into the temporary index and reads back the tree", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/tmp/hone-w12"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, scratchFolder] = roots.value;

    const indexRun = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValueOnce({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } })
      .mockReturnValueOnce({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { status: 0, stdout: "4b825dc6\n", stderr: "" },
      });
    const createGit = vi
      .fn<(request: { readonly indexFile?: string }) => ExecutionPort<"captured", "none">>()
      .mockReturnValue({ run: indexRun });
    const trees = createTargetTreePort({
      git: { run: vi.fn<ExecutionPort<"captured", "none">["run"]>() },
      createGit,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const tree = trees.read({ repo: targetRoot, indexDirectory: scratchFolder, excluded: [] });

    expect({ tree, index: createGit.mock.calls, indexGit: indexRun.mock.calls }).toEqual({
      tree: { outcome: "ok", value: "4b825dc6" },
      index: [[{ indexFile: "/tmp/hone-w12/index" }]],
      indexGit: [
        [
          {
            arguments: ["-c", "core.splitIndex=false", "read-tree", "HEAD"],
            cwd: "/work/large-repo",
          },
        ],
        [{ arguments: ["-c", "core.splitIndex=false", "add", "--all"], cwd: "/work/large-repo" }],
        [{ arguments: ["-c", "core.splitIndex=false", "write-tree"], cwd: "/work/large-repo" }],
      ],
    });
  });
});

describe("createTargetTreePort read, leaving files out", () => {
  it("takes the excluded pathspecs out of the temporary index before it reads back the tree", () => {
    const roots = everyOk({ entries: ["/t", "/w"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot, scratchFolder] = roots.value;

    const indexRun = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValueOnce({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } })
      .mockReturnValueOnce({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } })
      .mockReturnValueOnce({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } })
      .mockReturnValueOnce({
        outcome: "ok",
        value: { status: 0, stdout: "4b825dc6\n", stderr: "" },
      });
    const trees = createTargetTreePort({
      git: { run: vi.fn<ExecutionPort<"captured", "none">["run"]>() },
      createGit: vi
        .fn<(request: { readonly indexFile?: string }) => ExecutionPort<"captured", "none">>()
        .mockReturnValue({ run: indexRun }),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const tree = trees.read({
      repo: targetRoot,
      indexDirectory: scratchFolder,
      excluded: ["hone-records", ":(glob)**/hone.config.json"],
    });

    expect({ tree, indexGit: indexRun.mock.calls }).toEqual({
      tree: { outcome: "ok", value: "4b825dc6" },
      indexGit: [
        [{ arguments: ["-c", "core.splitIndex=false", "read-tree", "HEAD"], cwd: "/t" }],
        [{ arguments: ["-c", "core.splitIndex=false", "add", "--all"], cwd: "/t" }],
        [
          {
            arguments: [
              "-c",
              "core.splitIndex=false",
              "rm",
              "--cached",
              "-r",
              "-q",
              "--ignore-unmatch",
              "--",
              "hone-records",
              ":(glob)**/hone.config.json",
            ],
            cwd: "/t",
          },
        ],
        [{ arguments: ["-c", "core.splitIndex=false", "write-tree"], cwd: "/t" }],
      ],
    });
  });

  it("refuses the tree when git cannot take the excluded files out", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/tmp/hone-w12"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, scratchFolder] = roots.value;

    const indexRun = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValueOnce({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } })
      .mockReturnValueOnce({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } })
      .mockReturnValueOnce({ outcome: "ok", value: { status: 128, stdout: "", stderr: "fatal" } });
    const trees = createTargetTreePort({
      git: { run: vi.fn<ExecutionPort<"captured", "none">["run"]>() },
      createGit: vi
        .fn<(request: { readonly indexFile?: string }) => ExecutionPort<"captured", "none">>()
        .mockReturnValue({ run: indexRun }),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const tree = trees.read({
      repo: targetRoot,
      indexDirectory: scratchFolder,
      excluded: ["hone-records"],
    });

    expect({ tree, calls: indexRun.mock.calls.length }).toEqual({
      tree: {
        outcome: "failed",
        error: {
          kind: "target-tree-unread",
          command: { kind: "exited", status: 128, output: "fatal" },
        },
      },
      calls: 3,
    });
  });
});

describe("createTargetTreePort write", () => {
  it("writes the tree into the copy's index and files", () => {
    const roots = everyOk({ entries: ["/work/copy"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [sampleCopy] = roots.value;

    const run = vi
      .fn<ExecutionPort<"captured", "none">["run"]>()
      .mockReturnValue({ outcome: "ok", value: { status: 0, stdout: "", stderr: "" } });
    const trees = createTargetTreePort({
      git: { run },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
      createGit:
        vi.fn<(request: { readonly indexFile?: string }) => ExecutionPort<"captured", "none">>(),
    });

    const written = trees.write({ copy: sampleCopy, tree: "4b825dc6" });

    expect({ written, git: run.mock.calls }).toEqual({
      written: { outcome: "ok", value: null },
      git: [[{ arguments: ["read-tree", "-u", "--reset", "4b825dc6"], cwd: "/work/copy" }]],
    });
  });
});
