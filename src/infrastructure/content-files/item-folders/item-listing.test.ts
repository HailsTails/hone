import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import {
  createDirectoryPort,
  type DirectorySurface,
} from "../../node/file-system/file-system-port.ts";
import { createPathPort } from "../../node/path-port.ts";
import { filesUnder } from "./item-listing.ts";

const ROOT = "/content";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => ROOT });

describe("filesUnder", () => {
  it("gives every file under the root, from nested folders too, as a relative path in code point order", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const list = vi
      .fn<DirectorySurface["list"]>()
      .mockReturnValueOnce([
        { name: "principles", kind: "directory" },
        { name: "a-b", kind: "directory" },
        { name: "a", kind: "directory" },
        { name: "notes.txt", kind: "file" },
      ])
      .mockReturnValueOnce([{ name: "b.md", kind: "file" }])
      .mockReturnValueOnce([{ name: "c.md", kind: "file" }])
      .mockReturnValueOnce([{ name: "tests-are-ours.md", kind: "file" }]);
    const directory = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    });

    const files = filesUnder({ directory, path: PATH, root: root.value });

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

    const files = filesUnder({ directory, path: PATH, root: root.value });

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

    const files = filesUnder({ directory, path: PATH, root: root.value });

    expect(files).toEqual({
      outcome: "failed",
      error: {
        path: "/content/gone",
        detail: { kind: "parser-text", parser: "node", text: "ENOENT: /content/gone" },
      },
    });
  });

  it("fails naming a joined folder that is not absolute, listing nothing", () => {
    const root = createAbsoluteRoot(ROOT);
    assert(root.outcome === "ok");
    const list = vi.fn<DirectorySurface["list"]>();
    const directory = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    });

    const files = filesUnder({
      directory,
      path: { join: vi.fn<typeof PATH.join>().mockReturnValueOnce("content") },
      root: root.value,
    });

    expect(files).toEqual({
      outcome: "failed",
      error: { path: "content", detail: { kind: "path-not-absolute" } },
    });
    expect(list).not.toHaveBeenCalled();
  });
});
