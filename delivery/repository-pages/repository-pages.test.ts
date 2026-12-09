import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../src/application/ports/file-system/directory-port.ts";
import type { DirectoryTreePort } from "../../src/application/ports/file-system/directory-tree-port.ts";
import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { readRepositoryPages } from "./repository-pages.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("readRepositoryPages", () => {
  it("reads the text of each markdown page and lists every file's path", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const list = vi.fn<DirectoryPort["list"]>().mockReturnValue({
      outcome: "ok",
      value: [
        { name: "README.md", kind: "file" },
        { name: "src", kind: "directory" },
      ],
    });
    const listTree = vi.fn<DirectoryTreePort["list"]>().mockReturnValue({
      outcome: "ok",
      value: [{ path: "hone.ts", name: "hone.ts", kind: "file" }],
    });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "[entry](src/hone.ts)" });

    const pages = readRepositoryPages({
      repoRoot: repoRoot.value,
      directory: { list },
      directoryTree: { list: listTree },
      path: PATH,
      fileText: { read },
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

  it("names the page it could not read", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const list = vi.fn<DirectoryPort["list"]>().mockReturnValue({
      outcome: "ok",
      value: [{ name: "README.md", kind: "file" }],
    });
    const listTree = vi.fn<DirectoryTreePort["list"]>();
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "/repo/README.md", detail: "EACCES" },
    });

    const pages = readRepositoryPages({
      repoRoot: repoRoot.value,
      directory: { list },
      directoryTree: { list: listTree },
      path: PATH,
      fileText: { read },
    });

    expect(pages).toEqual({ outcome: "failed", error: "README.md: EACCES" });
  });
});
