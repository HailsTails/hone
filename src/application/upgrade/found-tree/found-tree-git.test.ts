import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { GitPort } from "../../ports/git-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import { createFoundTreeText, createFoundTreeGit } from "./found-tree-git.ts";

const REPO_ROOT = "/repo";

const FILE = repoPathOf("src/a.ts");

const WRITTEN = repoPathOf("hone.eslint.d.mts");

const PATH: PathPort = {
  join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/src/a.ts"),
  joinRepository: vi.fn<PathPort["joinRepository"]>(),
  relative: vi.fn<PathPort["relative"]>(),
  directoryOf: vi.fn<PathPort["directoryOf"]>(),
  repositoryDirectoryOf: vi.fn<PathPort["repositoryDirectoryOf"]>(),
  resolve: vi.fn<PathPort["resolve"]>(),
  fromFileUrl: vi.fn<PathPort["fromFileUrl"]>(),
};

const createUnderlyingGit = (): Pick<GitPort, "trackedPaths"> => ({
  trackedPaths: vi.fn<GitPort["trackedPaths"]>().mockReturnValue({ outcome: "ok", value: [FILE] }),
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

const createFoundTree = (request: {
  readonly written: readonly RepoPath[];
  readonly removed: readonly RepoPath[];
}) => {
  const git = createUnderlyingGit();
  return {
    git,
    found: createFoundTreeGit({ git, written: request.written, removed: request.removed }),
  };
};

const QUERY = { file: FILE };

describe("createFoundTreeText, the text of a file in the tree the upgrade found", () => {
  it("reads a file's text from the working tree, at the file's place in the repository", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const fileText = treeHolding({ text: "export const a = 1;\n" });
    const found = createFoundTreeText({ fileText, path: PATH });

    const text = found.readText({ ...QUERY, repoRoot: repoRoot.value });

    expect({ text, read: vi.mocked(fileText.read).mock.calls }).toEqual({
      text: {
        outcome: "ok",
        value: { presence: "present-in-tree", text: "export const a = 1;\n" },
      },
      read: [[{ path: "/repo/src/a.ts" }]],
    });
  });

  it("reports a file the working tree lacks as absent", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const found = createFoundTreeText({ fileText: treeLacking(), path: PATH });

    const text = found.readText({ ...QUERY, repoRoot: repoRoot.value });

    expect(text).toEqual({ outcome: "ok", value: { presence: "absent-from-tree" } });
  });

  it("fails, naming the tree, when a file the working tree holds cannot be read, rather than calling it absent", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const found = createFoundTreeText({ fileText: treeUnreadable(), path: PATH });

    const text = found.readText({ ...QUERY, repoRoot: repoRoot.value });

    expect(text).toEqual({
      outcome: "failed",
      error: { kind: "git-failed", command: "read the tree the upgrade found", detail: "EACCES" },
    });
  });
});

describe("createFoundTreeGit, the files tracked once the upgrade is committed", () => {
  it("leaves the tracked paths to the git it wraps when the upgrade has written nothing", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const { found } = createFoundTree({ written: [], removed: [] });

    const tracked = found.trackedPaths({ repoRoot: repoRoot.value });

    expect(tracked).toEqual({ outcome: "ok", value: [FILE] });
  });

  it("counts each file the upgrade wrote as tracked, once, as committing the upgrade will", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const { found } = createFoundTree({
      written: [WRITTEN, FILE],
      removed: [],
    });

    const tracked = found.trackedPaths({ repoRoot: repoRoot.value });

    expect(tracked).toEqual({
      outcome: "ok",
      value: [FILE, WRITTEN],
    });
  });

  it("leaves out what the upgrade removes, then adds what it writes, so a file in both stays", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const moved = repoPathOf("rules/acme/old.ts");
    const { found, git } = createFoundTree({
      written: [WRITTEN, FILE],
      removed: [moved, FILE],
    });
    vi.mocked(git.trackedPaths).mockReturnValue({ outcome: "ok", value: [moved, FILE] });

    const tracked = found.trackedPaths({ repoRoot: repoRoot.value });

    expect(tracked).toEqual({ outcome: "ok", value: [WRITTEN, FILE] });
  });

  it("hands back the wrapped git's failure to list tracked paths, adding nothing", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const { found, git } = createFoundTree({
      written: [WRITTEN],
      removed: [],
    });
    const failure = {
      outcome: "failed",
      error: { kind: "git-failed", command: "git ls-files", detail: "not a repository" },
    } as const;
    vi.mocked(git.trackedPaths).mockReturnValue(failure);

    const tracked = found.trackedPaths({ repoRoot: repoRoot.value });

    expect(tracked).toEqual(failure);
  });
});
