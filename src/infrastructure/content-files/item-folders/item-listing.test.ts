import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryEntry } from "../../../application/ports/file-system/directory-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import {
  createDirectoryPort,
  type DirectorySurface,
} from "../../node/file-system/file-system-port.ts";
import { createPathPort } from "../../node/path-port.ts";
import { listRootItemFiles, listItemFiles } from "./item-listing.ts";

const ROOT = "/content";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => ROOT });

describe("listRootItemFiles", () => {
  it("gives every file under the root, from nested folders too, as a relative path in code point order", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const rootEntries: readonly DirectoryEntry[] = [
      { name: "principles", kind: "directory" },
      { name: "a-b", kind: "directory" },
      { name: "a", kind: "directory" },
      { name: "notes.txt", kind: "file" },
    ];
    const list = vi
      .fn<DirectorySurface["list"]>()
      .mockReturnValueOnce(rootEntries)
      .mockReturnValueOnce([{ name: "b.md", kind: "file" }])
      .mockReturnValueOnce([{ name: "c.md", kind: "file" }])
      .mockReturnValueOnce([{ name: "tests-are-ours.md", kind: "file" }]);
    const directory = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    });

    const files = listRootItemFiles({ directory, path: PATH, root: root.value });

    expect(files).toEqual({
      outcome: "ok",
      value: ["a-b/c.md", "a/b.md", "notes.txt", "principles/tests-are-ours.md"],
    });
  });

  it("gives nothing for a root that holds no files", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const list = vi.fn<DirectorySurface["list"]>().mockReturnValueOnce([]);
    const directory = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    });

    const files = listRootItemFiles({ directory, path: PATH, root: root.value });

    expect(files).toEqual({
      outcome: "ok",
      value: [],
    });
  });

  it("fails with the folder it could not list", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const list = vi
      .fn<DirectorySurface["list"]>()
      .mockReturnValueOnce([{ name: "gone", kind: "directory" }])
      .mockThrow(new Error("ENOENT: /content/gone"));
    const directory = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    });

    const files = listRootItemFiles({ directory, path: PATH, root: root.value });

    expect(files).toEqual({
      outcome: "failed",
      error: {
        kind: "directory-unreadable",
        path: "/content/gone",
        detail: "ENOENT: /content/gone",
      },
    });
  });
  it("lists the catalogue's items for the upgrade and never opens the vocabulary's folder", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const list = vi
      .fn<DirectorySurface["list"]>()
      .mockReturnValueOnce([{ name: "typescript", kind: "directory" }])
      .mockReturnValueOnce([
        { name: "vocabulary", kind: "directory" },
        { name: "recipes", kind: "directory" },
      ])
      .mockReturnValueOnce([{ name: "guard-clauses.md", kind: "file" }]);
    const directory = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    });

    const files = listRootItemFiles({ directory, path: PATH, root: root.value });

    expect({ files, listed: list.mock.calls }).toEqual({
      files: { outcome: "ok", value: ["typescript/recipes/guard-clauses.md"] },
      listed: [
        [{ path: "/content" }],
        [{ path: "/content/typescript" }],
        [{ path: "/content/typescript/recipes" }],
      ],
    });
  });
});

describe("listItemFiles", () => {
  it("lists only the folder within the root, giving each file's path from the root", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const list = vi.fn<DirectorySurface["list"]>().mockReturnValueOnce([
      { name: "over.md", kind: "file" },
      { name: "of.md", kind: "file" },
    ]);
    const directory = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    });

    const files = listItemFiles({
      directory,
      path: PATH,
      root: root.value,
      within: ["typescript", "vocabulary"],
      holder: "vocabulary",
    });

    expect({ files, listed: list.mock.calls }).toEqual({
      files: {
        outcome: "ok",
        value: ["typescript/vocabulary/of.md", "typescript/vocabulary/over.md"],
      },
      listed: [[{ path: "/content/typescript/vocabulary" }]],
    });
  });

  it("never lists a folder that holds items for another holder", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const list = vi
      .fn<DirectorySurface["list"]>()
      .mockReturnValueOnce([
        { name: "vocabulary", kind: "directory" },
        { name: "recipes", kind: "directory" },
      ])
      .mockReturnValueOnce([{ name: "guard-clauses.md", kind: "file" }]);
    const directory = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    });

    const files = listItemFiles({
      directory,
      path: PATH,
      root: root.value,
      within: ["typescript"],
      holder: "catalogue",
    });

    expect({ files, listed: list.mock.calls }).toEqual({
      files: { outcome: "ok", value: ["typescript/recipes/guard-clauses.md"] },
      listed: [[{ path: "/content/typescript" }], [{ path: "/content/typescript/recipes" }]],
    });
  });
});
