import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readFolderItems } from "./read-folder-items.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/content" });

describe("readFolderItems", () => {
  it("reads the items of one folder within the root, each placed by its path from the root", () => {
    const root = createAbsoluteRoot("/content");
    assert(root.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "# Over\n\nNot an ending here.\n" })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "kind": "plain-word", "word": "Over" }' });
    const list = vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
      outcome: "ok",
      value: [
        { name: "over.json", kind: "file" },
        { name: "over.md", kind: "file" },
      ],
    });

    const items = readFolderItems({
      fileText: {
        read,
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      directory: { list, create: vi.fn<DirectoryPort["create"]>() },
      path: PATH,
      root: root.value,
      within: ["typescript", "vocabulary"],
      holder: "vocabulary",
    });

    expect({ items, listed: list.mock.calls, read: read.mock.calls }).toEqual({
      items: {
        outcome: "ok",
        value: [
          {
            name: "over",
            within: undefined,
            title: "Over",
            item: { kind: "term", facts: { kind: "plain-word", word: "Over" } },
            sourceFile: "/content/typescript/vocabulary/over.md",
          },
        ],
      },
      listed: [[{ path: "/content/typescript/vocabulary" }]],
      read: [
        [{ path: "/content/typescript/vocabulary/over.md" }],
        [{ path: "/content/typescript/vocabulary/over.json" }],
      ],
    });
  });

  it("fails naming the folder it could not list", () => {
    const root = createAbsoluteRoot("/content");
    assert(root.outcome === "ok");

    const items = readFolderItems({
      fileText: {
        read: vi.fn<FileTextPort["read"]>(),
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      directory: {
        list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
          outcome: "failed",
          error: { kind: "directory-unreadable", path: root.value, detail: "EACCES" },
        }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      path: PATH,
      root: root.value,
      within: ["typescript", "vocabulary"],
      holder: "vocabulary",
    });

    expect(items).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/content", detail: "EACCES" },
    });
  });

  it("reads only the items its holder keeps, leaving the vocabulary's terms out of the catalogue's read", () => {
    const root = createAbsoluteRoot("/content");
    assert(root.outcome === "ok");
    const read = vi.fn<FileTextPort["read"]>();
    const list = vi
      .fn<DirectoryPort["list"]>()
      .mockReturnValueOnce({ outcome: "ok", value: [{ name: "vocabulary", kind: "directory" }] })
      .mockReturnValueOnce({
        outcome: "ok",
        value: [
          { name: "over.json", kind: "file" },
          { name: "over.md", kind: "file" },
        ],
      });

    const items = readFolderItems({
      fileText: {
        read,
        exists: vi.fn<FileTextPort["exists"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      directory: { list, create: vi.fn<DirectoryPort["create"]>() },
      path: PATH,
      root: root.value,
      within: ["typescript"],
      holder: "catalogue",
    });

    expect(items).toEqual({ outcome: "ok", value: [] });
    expect(read).not.toHaveBeenCalled();
  });

  it("fails on the first item whose read fails, naming the facts file it could not read", () => {
    const root = createAbsoluteRoot("/content");
    assert(root.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "# Of\n" })
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "of.json", detail: "EIO" },
      })
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "via.md", detail: "EACCES" },
      });
    const list = vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
      outcome: "ok",
      value: [
        { name: "of.json", kind: "file" },
        { name: "of.md", kind: "file" },
        { name: "via.md", kind: "file" },
      ],
    });

    const items = readFolderItems({
      fileText: {
        read,
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        write: vi.fn<FileTextPort["write"]>(),
      },
      directory: { list, create: vi.fn<DirectoryPort["create"]>() },
      path: PATH,
      root: root.value,
      within: ["typescript", "vocabulary"],
      holder: "vocabulary",
    });

    expect({ items, read: read.mock.calls }).toEqual({
      items: {
        outcome: "failed",
        error: {
          kind: "file-unreadable",
          path: "/content/typescript/vocabulary/of.json",
          detail: "EIO",
        },
      },
      read: [
        [{ path: "/content/typescript/vocabulary/of.md" }],
        [{ path: "/content/typescript/vocabulary/of.json" }],
        [{ path: "/content/typescript/vocabulary/via.md" }],
      ],
    });
  });
});
