import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import type { ListedEntry } from "../../../domain/repository/listed-entry.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { GitPort } from "../../ports/git-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import { createFoundTreeText, createFoundTreeGit } from "./found-tree-git.ts";

const REPO_ROOT = "/repo";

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

const createUnderlyingGit = (tracked: readonly ListedEntry[]): Pick<GitPort, "trackedEntries"> => ({
  trackedEntries: vi
    .fn<GitPort["trackedEntries"]>()
    .mockReturnValue({ outcome: "ok", value: tracked }),
});

const createFoundTree = (request: {
  readonly tracked: readonly ListedEntry[];
  readonly written: readonly RepoPath[];
  readonly removed: readonly RepoPath[];
}) => {
  const git = createUnderlyingGit(request.tracked);
  return {
    git,
    found: createFoundTreeGit({ git, written: request.written, removed: request.removed }),
  };
};

describe("createFoundTreeText, the text of a file in the tree the upgrade found", () => {
  it("reads a file's text from the working tree, at the file's place in the repository", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "export const a = 1;\n" });
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const found = createFoundTreeText({ fileText: { read, exists }, path: PATH });

    const text = found.readText({ file: file.value, repoRoot: repoRoot.value });

    expect({ text, read: read.mock.calls }).toEqual({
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
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const fileText = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    };
    const found = createFoundTreeText({ fileText, path: PATH });

    const text = found.readText({ file: file.value, repoRoot: repoRoot.value });

    expect(text).toEqual({ outcome: "ok", value: { presence: "absent-from-tree" } });
  });

  it("fails, naming the file, when a file the working tree holds cannot be read, rather than calling it absent", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const fileText = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/src/a.ts", detail: "EACCES" },
      }),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
    };
    const found = createFoundTreeText({ fileText, path: PATH });

    const text = found.readText({ file: file.value, repoRoot: repoRoot.value });

    expect(text).toEqual({
      outcome: "failed",
      error: {
        kind: "found-tree-file-unreadable",
        file: file.value,
        detail: "EACCES",
      },
    });
  });
});

describe("createFoundTreeGit, the files tracked once the upgrade is committed", () => {
  it("leaves the tracked paths to the git it wraps when the upgrade has written nothing", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const { found } = createFoundTree({
      tracked: [{ kind: "file", path: file.value }],
      written: [],
      removed: [],
    });

    const tracked = found.trackedEntries({ repoRoot: repoRoot.value });

    expect(tracked).toEqual({ outcome: "ok", value: [{ kind: "file", path: FILE }] });
  });

  it("counts each file the upgrade wrote as tracked, once, as committing the upgrade will", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const written = createRepoPath(WRITTEN);
    assert(written.outcome === "ok");
    const { found } = createFoundTree({
      tracked: [{ kind: "file", path: file.value }],
      written: [written.value, file.value],
      removed: [],
    });

    const tracked = found.trackedEntries({ repoRoot: repoRoot.value });

    expect(tracked).toEqual({
      outcome: "ok",
      value: [
        { kind: "file", path: FILE },
        { kind: "file", path: WRITTEN },
      ],
    });
  });

  it("leaves out what the upgrade removes, keeps a name it can't hold, then adds what it writes, so a file in both stays", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const written = createRepoPath(WRITTEN);
    assert(written.outcome === "ok");
    const moved = createRepoPath("rules/acme/old.ts");
    assert(moved.outcome === "ok");
    const { found } = createFoundTree({
      tracked: [
        { kind: "file", path: moved.value },
        { kind: "file", path: file.value },
        { kind: "unheld", name: "src/z\uDCFF.ts" },
      ],
      written: [written.value, file.value],
      removed: [moved.value, file.value],
    });

    const tracked = found.trackedEntries({ repoRoot: repoRoot.value });

    expect(tracked).toEqual({
      outcome: "ok",
      value: [
        { kind: "unheld", name: "src/z\uDCFF.ts" },
        { kind: "file", path: WRITTEN },
        { kind: "file", path: FILE },
      ],
    });
  });

  it("hands back the wrapped git's failure to list tracked paths, adding nothing", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const written = createRepoPath(WRITTEN);
    assert(written.outcome === "ok");
    const { found, git } = createFoundTree({
      tracked: [],
      written: [written.value],
      removed: [],
    });
    const failure = {
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git ls-files",
        fault: { kind: "parser-text", parser: "git", text: "not a repository" },
      },
    } as const;
    vi.mocked(git.trackedEntries).mockReturnValue(failure);

    const tracked = found.trackedEntries({ repoRoot: repoRoot.value });

    expect(tracked).toEqual(failure);
  });
});
