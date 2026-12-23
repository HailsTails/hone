import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { DirectoryRemovalPort } from "../../../application/ports/file-system/directory-removal-port.ts";
import type { EntryKindPort } from "../../../application/ports/file-system/entry-kind-port.ts";
import type { FileRemovalPort } from "../../../application/ports/file-system/file-removal-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../content-files/absolute-path.ts";
import { createDefaultPathPort } from "../path-port.ts";
import { createDefaultDirectoryTreePort, createDirectoryTreePort } from "./directory-tree-port.ts";
import {
  createDefaultDirectoryPort,
  createDefaultEntryKindPort,
  createDefaultFileTextPort,
} from "./file-system-port.ts";
import { createTemporaryDirectoryOutside } from "./temporary-directory-port.ts";

const FOLDER = "/repo/scratch";

const IS_DIRECTORY = { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory") };

const OK_REMOVAL = { outcome: "ok", value: undefined } as const;

const createDirectory = (list: DirectoryPort["list"]): DirectoryPort => ({
  list,
  create: vi.fn<DirectoryPort["create"]>(),
});

const TOP_AND_NESTED = {
  outcome: "ok",
  value: [
    { name: "top.txt", kind: "file" },
    { name: "nested", kind: "directory" },
  ],
} as const;

const LEAF = { outcome: "ok", value: [{ name: "leaf.txt", kind: "file" }] } as const;

describe("createDirectoryTreePort", () => {
  it("lists every entry under the folder by slash-separated path in path order", () => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const tree = createDirectoryTreePort({
      directory: createDirectory(
        vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce(TOP_AND_NESTED)
          .mockReturnValueOnce(LEAF),
      ),
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
      entryKind: IS_DIRECTORY,
    });

    const listed = tree.list({ path: folder.value });

    expect(listed).toEqual({
      outcome: "ok",
      value: [
        { path: "nested", name: "nested", kind: "directory" },
        { path: "nested/leaf.txt", name: "leaf.txt", kind: "file" },
        { path: "top.txt", name: "top.txt", kind: "file" },
      ],
    });
  });

  it("reports a folder the directory port cannot read as unreadable with its detail", () => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const tree = createDirectoryTreePort({
      directory: createDirectory(
        vi.fn<DirectoryPort["list"]>().mockReturnValue({
          outcome: "failed",
          error: {
            kind: "directory-unreadable",
            path: folder.value,
            detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
          },
        }),
      ),
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directoryRemoval: { removeEmpty: vi.fn<DirectoryRemovalPort["removeEmpty"]>() },
      entryKind: IS_DIRECTORY,
    });

    const listed = tree.list({ path: folder.value });

    expect(listed).toEqual({
      outcome: "failed",
      error: {
        kind: "directory-tree-unreadable",
        path: folder.value,
        detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
    });
  });

  it("removes each entry in listing order, each folder emptied before it is removed", () => {
    const roots = everyOk({
      entries: [FOLDER, "/repo/scratch/nested"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [folder, nested] = roots.value;
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue(OK_REMOVAL);
    const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue(OK_REMOVAL);
    const tree = createDirectoryTreePort({
      directory: createDirectory(
        vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValueOnce(TOP_AND_NESTED)
          .mockReturnValueOnce(LEAF),
      ),
      fileRemoval: { remove },
      directoryRemoval: { removeEmpty },
      entryKind: IS_DIRECTORY,
    });

    const removed = tree.remove({ path: folder });

    expect(removed).toEqual(OK_REMOVAL);
    expect(remove.mock.calls).toEqual([
      [{ path: "/repo/scratch/top.txt" }],
      [{ path: "/repo/scratch/nested/leaf.txt" }],
    ]);
    expect(removeEmpty.mock.calls).toEqual([[{ path: nested }], [{ path: folder }]]);
  });

  it("reports a file it cannot remove as unremovable with its detail, removing no folder", () => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unremovable",
        path: "/repo/scratch/top.txt",
        detail: { kind: "parser-text", parser: "node", text: "EPERM" },
      },
    });
    const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>();
    const tree = createDirectoryTreePort({
      directory: createDirectory(
        vi
          .fn<DirectoryPort["list"]>()
          .mockReturnValue({ outcome: "ok", value: [{ name: "top.txt", kind: "file" }] }),
      ),
      fileRemoval: { remove },
      directoryRemoval: { removeEmpty },
      entryKind: IS_DIRECTORY,
    });

    const removed = tree.remove({ path: folder.value });

    expect(removed).toEqual({
      outcome: "failed",
      error: {
        kind: "directory-tree-unremovable",
        path: "/repo/scratch/top.txt",
        detail: { kind: "parser-text", parser: "node", text: "EPERM" },
      },
    });
    expect(removeEmpty).not.toHaveBeenCalled();
  });

  it("reports a folder it cannot remove as unremovable with its detail", () => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "directory-unremovable",
        path: folder.value,
        detail: { kind: "parser-text", parser: "node", text: "ENOTEMPTY" },
      },
    });
    const tree = createDirectoryTreePort({
      directory: createDirectory(
        vi.fn<DirectoryPort["list"]>().mockReturnValue({ outcome: "ok", value: [] }),
      ),
      fileRemoval: { remove: vi.fn<FileRemovalPort["remove"]>() },
      directoryRemoval: { removeEmpty },
      entryKind: IS_DIRECTORY,
    });

    const removed = tree.remove({ path: folder.value });

    expect(removed).toEqual({
      outcome: "failed",
      error: {
        kind: "directory-tree-unremovable",
        path: folder.value,
        detail: { kind: "parser-text", parser: "node", text: "ENOTEMPTY" },
      },
    });
  });
});

describe("createDirectoryTreePort removing where nothing is at the path", () => {
  it("removes nothing, and succeeds", () => {
    const folder = createAbsoluteRoot(FOLDER);
    assert(folder.outcome === "ok");
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const removeEmpty = vi.fn<DirectoryRemovalPort["removeEmpty"]>();
    const tree = createDirectoryTreePort({
      directory: createDirectory(vi.fn<DirectoryPort["list"]>()),
      fileRemoval: { remove },
      directoryRemoval: { removeEmpty },
      entryKind: { kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("absent") },
    });

    const removed = tree.remove({ path: folder.value });

    expect(removed).toEqual(OK_REMOVAL);
    expect(remove).not.toHaveBeenCalled();
    expect(removeEmpty).not.toHaveBeenCalled();
  });
});

describe("createDefaultDirectoryTreePort", () => {
  it("lists every file and folder under a folder by slash-separated path, then removes the whole tree", () => {
    const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
    assert(root.outcome === "ok");
    const created = createTemporaryDirectoryOutside({ outside: root.value });
    assert(created.outcome === "ok", "the scratch folder is made");
    const scratch = created.value;
    const directory = createDefaultDirectoryPort({});
    const fileText = createDefaultFileTextPort({});
    const tree = createDefaultDirectoryTreePort();
    assert(
      directory.create({ path: absolutePathSchema.parse(`${scratch}/nested/deeper`) }).outcome ===
        "ok",
      "the nested folders are made",
    );
    assert(
      fileText.write({ path: `${scratch}/top.txt`, text: "top" }).outcome === "ok",
      "the top file is written",
    );
    assert(
      fileText.write({ path: `${scratch}/nested/deeper/leaf.txt`, text: "leaf" }).outcome === "ok",
      "the leaf file is written",
    );

    const listed = tree.list({ path: scratch });
    const removed = tree.remove({ path: scratch });
    const kind = createDefaultEntryKindPort({}).kindOf({ path: scratch });

    expect(listed).toEqual({
      outcome: "ok",
      value: [
        { path: "nested", name: "nested", kind: "directory" },
        { path: "nested/deeper", name: "deeper", kind: "directory" },
        { path: "nested/deeper/leaf.txt", name: "leaf.txt", kind: "file" },
        { path: "top.txt", name: "top.txt", kind: "file" },
      ],
    });
    expect(removed).toEqual(OK_REMOVAL);
    expect(kind).toBe("absent");
  });
});
