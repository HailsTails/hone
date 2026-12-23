import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { GitPort } from "../../src/application/ports/git-port.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { readRepositoryPages } from "./repository-pages.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("readRepositoryPages", () => {
  it("reads the text of each page Git tracks and lists every tracked path", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const tracked = everyOk({
      entries: ["README.md", "src/hone.ts"] as const,
      resolve: createRepoPath,
    });
    assert(tracked.outcome === "ok");
    const trackedPaths = vi
      .fn<GitPort["trackedPaths"]>()
      .mockReturnValue({ outcome: "ok", value: tracked.value });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "[entry](src/hone.ts)" });

    const pages = readRepositoryPages({
      repoRoot: repoRoot.value,
      git: { trackedPaths },
      fileText: { read },
      path: PATH,
    });

    expect(pages).toEqual({
      outcome: "ok",
      value: {
        pages: [{ path: "README.md", text: "[entry](src/hone.ts)" }],
        paths: ["README.md", "src/hone.ts"],
      },
    });
    expect(read.mock.calls).toEqual([[{ path: "/repo/README.md" }]]);
  });

  it("fails with the page it could not read and its read failure", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const readme = createRepoPath("README.md");
    assert(readme.outcome === "ok");
    const trackedPaths = vi
      .fn<GitPort["trackedPaths"]>()
      .mockReturnValue({ outcome: "ok", value: [readme.value] });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unreadable",
        path: "/repo/README.md",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });

    const pages = readRepositoryPages({
      repoRoot: repoRoot.value,
      git: { trackedPaths },
      fileText: { read },
      path: PATH,
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "page-unread",
        page: "README.md",
        failure: {
          kind: "unreadable",
          path: "/repo/README.md",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
    });
  });

  it("fails with Git's own failure when it cannot list the tracked paths", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const trackedPaths = vi.fn<GitPort["trackedPaths"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git ls-files -z",
        fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
      },
    });
    const read = vi.fn<FileTextPort["read"]>();

    const pages = readRepositoryPages({
      repoRoot: repoRoot.value,
      git: { trackedPaths },
      fileText: { read },
      path: PATH,
    });

    expect(pages).toEqual({
      outcome: "failed",
      error: {
        kind: "tracked-paths-unlisted",
        failure: {
          kind: "git-failed",
          command: "git ls-files -z",
          fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
        },
      },
    });
  });
});
