import { assert, describe, expect, it, vi } from "vitest";

import { absoluteRootOf } from "../../../domain/repository/absolute-root-of.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { GitPort } from "../../ports/git-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import { foundTreeGitOf } from "./found-tree-git.ts";
import { FOUND_TREE_REVISION } from "./found-tree-reach.ts";

const REPO_ROOT = absoluteRootOf("/repo");

const FILE = "src/a.ts";

const WRITTEN = "hone.eslint.d.mts";

const PATH: PathPort = {
  join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/a.ts"),
  joinRepository: vi.fn<PathPort["joinRepository"]>(),
  relative: vi.fn<PathPort["relative"]>(),
  directoryOf: vi.fn<PathPort["directoryOf"]>(),
  repositoryDirectoryOf: vi.fn<PathPort["repositoryDirectoryOf"]>(),
  resolve: vi.fn<PathPort["resolve"]>(),
  fromFileUrl: vi.fn<PathPort["fromFileUrl"]>(),
};

const underlyingGit = (tracked: RepoPath): GitPort => ({
  trackedPaths: vi
    .fn<GitPort["trackedPaths"]>()
    .mockReturnValue({ outcome: "ok", value: [tracked] }),
  changedSince: vi.fn<GitPort["changedSince"]>(),
  contentInBase: vi.fn<GitPort["contentInBase"]>(),
  textInBase: vi.fn<GitPort["textInBase"]>(),
  renamedSince: vi.fn<GitPort["renamedSince"]>(),
});

const treeHolding = (request: { readonly text: string }) => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.text }),
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
});

const treeLacking = () => ({
  read: vi.fn<FileTextPort["read"]>(),
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
});

const treeUnreadable = () => ({
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({
    outcome: "failed",
    error: { kind: "unreadable", path: "/repo/src/a.ts", detail: "EACCES" },
  }),
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
});

const foundTreeOver = (request: {
  readonly fileText: Parameters<typeof foundTreeGitOf>[0]["fileText"];
  readonly written: readonly RepoPath[];
  readonly removed: readonly RepoPath[];
  readonly tracked: RepoPath;
}) => {
  const git = underlyingGit(request.tracked);
  return {
    git,
    found: foundTreeGitOf({
      git,
      fileText: request.fileText,
      path: PATH,
      written: request.written,
      removed: request.removed,
    }),
  };
};

const QUERY = { repoRoot: REPO_ROOT, baseRevision: FOUND_TREE_REVISION };

describe("foundTreeGitOf, git with the tree the upgrade found as its base", () => {
  it("reports nothing changed since the base, which is the tree itself, and never asks git", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const { found, git } = foundTreeOver({
      tracked: file.value,
      fileText: treeLacking(),
      written: [],
      removed: [],
    });
    expect({
      changed: found.changedSince({
        baseScope: "merge-base",
        repoRoot: REPO_ROOT,
        baseRevision: FOUND_TREE_REVISION,
      }),
      asked: vi.mocked(git.changedSince).mock.calls,
    }).toEqual({
      changed: { outcome: "ok", value: [] },
      asked: [],
    });
  });

  it("reports nothing renamed since the base, which is the tree itself, and never asks git", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const { found, git } = foundTreeOver({
      tracked: file.value,
      fileText: treeLacking(),
      written: [],
      removed: [],
    });
    expect({
      renamed: found.renamedSince({ repoRoot: REPO_ROOT, baseRevision: FOUND_TREE_REVISION }),
      asked: vi.mocked(git.renamedSince).mock.calls,
    }).toEqual({
      renamed: { outcome: "ok", value: new Map() },
      asked: [],
    });
  });

  it("reads a file's text in the base from the working tree, at the file's place in the repository", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const fileText = treeHolding({ text: "export const a = 1;\n" });
    const { found } = foundTreeOver({ tracked: file.value, fileText, written: [], removed: [] });
    expect({
      text: found.textInBase({ ...QUERY, file: file.value }),
      read: vi.mocked(fileText.read).mock.calls,
    }).toEqual({
      text: {
        outcome: "ok",
        value: { presence: "present-in-base", text: "export const a = 1;\n" },
      },
      read: [[{ path: "/repo/src/a.ts" }]],
    });
  });

  it("reports a file the working tree lacks as absent from the base", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const { found } = foundTreeOver({
      tracked: file.value,
      fileText: treeLacking(),
      written: [],
      removed: [],
    });
    const textInBased = found.textInBase({ ...QUERY, file: file.value });

    expect(textInBased).toEqual({
      outcome: "ok",
      value: { presence: "absent-from-base" },
    });
  });

  it("fails, naming the tree, when a file the working tree holds cannot be read, rather than calling it absent", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const { found } = foundTreeOver({
      tracked: file.value,
      fileText: treeUnreadable(),
      written: [],
      removed: [],
    });
    const textInBased = found.textInBase({ ...QUERY, file: file.value });

    expect(textInBased).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", command: "read the tree the upgrade found", detail: "EACCES" },
    });
  });

  it("reports a file's membership in the base from the working tree", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const present = foundTreeOver({
      tracked: file.value,
      fileText: treeHolding({ text: "x" }),
      written: [],
      removed: [],
    });
    const absent = foundTreeOver({
      tracked: file.value,
      fileText: treeLacking(),
      written: [],
      removed: [],
    });
    expect({
      present: present.found.contentInBase({ ...QUERY, file: file.value }),
      absent: absent.found.contentInBase({ ...QUERY, file: file.value }),
    }).toEqual({
      present: { outcome: "ok", value: "present-in-base" },
      absent: { outcome: "ok", value: "absent-from-base" },
    });
  });

  it("leaves the tracked paths to the git it wraps when the upgrade has written nothing", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const { found } = foundTreeOver({
      tracked: file.value,
      fileText: treeLacking(),
      written: [],
      removed: [],
    });
    const trackedPathsd = found.trackedPaths({ repoRoot: REPO_ROOT });

    expect(trackedPathsd).toEqual({ outcome: "ok", value: [file.value] });
  });

  it("counts each file the upgrade wrote as tracked, once, as committing the upgrade will", () => {
    const honeEslintDMtsFile = createRepoPath(WRITTEN);
    assert(honeEslintDMtsFile.outcome === "ok");
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const { found } = foundTreeOver({
      tracked: file.value,
      fileText: treeLacking(),
      written: [honeEslintDMtsFile.value, file.value],
      removed: [],
    });
    const trackedPathsd = found.trackedPaths({ repoRoot: REPO_ROOT });

    expect(trackedPathsd).toEqual({
      outcome: "ok",
      value: [file.value, honeEslintDMtsFile.value],
    });
  });

  it("leaves out what the upgrade removes, then adds what it writes, so a file in both stays", () => {
    const oldFile = createRepoPath("rules/acme/old.ts");
    assert(oldFile.outcome === "ok");
    const honeEslintDMtsFile = createRepoPath(WRITTEN);
    assert(honeEslintDMtsFile.outcome === "ok");
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const moved = oldFile.value;
    const { found, git } = foundTreeOver({
      tracked: file.value,
      fileText: treeLacking(),
      written: [honeEslintDMtsFile.value, file.value],
      removed: [moved, file.value],
    });
    vi.mocked(git.trackedPaths).mockReturnValue({ outcome: "ok", value: [moved, file.value] });

    const tracked = found.trackedPaths({ repoRoot: REPO_ROOT });

    expect(tracked).toEqual({ outcome: "ok", value: [honeEslintDMtsFile.value, file.value] });
  });

  it("hands back the wrapped git's failure to list tracked paths, adding nothing", () => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const honeEslintDMtsFile = createRepoPath(WRITTEN);
    assert(honeEslintDMtsFile.outcome === "ok");

    const { found, git } = foundTreeOver({
      tracked: file.value,
      fileText: treeLacking(),
      written: [honeEslintDMtsFile.value],
      removed: [],
    });
    const failure = {
      outcome: "failed",
      error: { kind: "git-failed", command: "git ls-files", detail: "not a repository" },
    } as const;
    vi.mocked(git.trackedPaths).mockReturnValue(failure);
    const trackedPathsd = found.trackedPaths({ repoRoot: REPO_ROOT });

    expect(trackedPathsd).toEqual(failure);
  });
});
