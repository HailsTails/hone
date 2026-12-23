import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryEntry } from "../../../application/ports/file-system/directory-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import {
  createDirectoryPort,
  createEntryKindPort,
  type DirectorySurface,
  type EntryKindSurface,
} from "./file-system-port.ts";

const DIRECTORY = "D:\\work\\project files\\src";

describe("createDirectoryPort", () => {
  it("forwards the unchanged native path once and returns all entries in UTF16 name order without mutating input", () => {
    const directory = createAbsoluteRoot(DIRECTORY);
    assert(directory.outcome === "ok");
    const entries: readonly DirectoryEntry[] = Object.freeze([
      { name: "\uE000", kind: "file" },
      { name: "é", kind: "directory" },
      { name: "a", kind: "file" },
      { name: "😀", kind: "file" },
      { name: "Z", kind: "directory" },
    ]);
    const list = vi.fn<DirectorySurface["list"]>().mockReturnValue(entries);

    const directoryOutcome = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    }).list({ path: directory.value });

    expect(directoryOutcome).toEqual({
      outcome: "ok",
      value: [
        { name: "Z", kind: "directory" },
        { name: "a", kind: "file" },
        { name: "é", kind: "directory" },
        { name: "😀", kind: "file" },
        { name: "\uE000", kind: "file" },
      ],
    });
    expect(directoryOutcome).not.toEqual({ outcome: "ok", value: entries });
    expect(entries).toEqual([
      { name: "\uE000", kind: "file" },
      { name: "é", kind: "directory" },
      { name: "a", kind: "file" },
      { name: "😀", kind: "file" },
      { name: "Z", kind: "directory" },
    ]);
    expect(list).toHaveBeenCalledExactlyOnceWith({ path: "D:\\work\\project files\\src" });
  });

  it("returns an observed empty directory as successful empty entries", () => {
    const directory = createAbsoluteRoot(DIRECTORY);
    assert(directory.outcome === "ok");
    const list = vi.fn<DirectorySurface["list"]>().mockReturnValue([]);

    const listed = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    }).list({ path: directory.value });

    expect(listed).toEqual({
      outcome: "ok",
      value: [],
    });
    expect(list).toHaveBeenCalledExactlyOnceWith({ path: directory.value });
  });

  it("preserves an external Error message and the affected directory", () => {
    const directory = createAbsoluteRoot(DIRECTORY);
    assert(directory.outcome === "ok");
    const list = vi.fn<DirectorySurface["list"]>().mockThrow(new Error("directory access denied"));

    const listed = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    }).list({ path: directory.value });

    expect(listed).toEqual({
      outcome: "failed",
      error: {
        kind: "directory-unreadable",
        path: directory.value,
        detail: { kind: "parser-text", parser: "node", text: "directory access denied" },
      },
    });
  });

  it("preserves a non-Error external failure as text with the affected directory", () => {
    const directory = createAbsoluteRoot(DIRECTORY);
    assert(directory.outcome === "ok");
    const list = vi.fn<DirectorySurface["list"]>().mockThrow("directory unavailable");

    const listed = createDirectoryPort({
      directory: { list, create: vi.fn<DirectorySurface["create"]>() },
    }).list({ path: directory.value });

    expect(listed).toEqual({
      outcome: "failed",
      error: {
        kind: "directory-unreadable",
        path: directory.value,
        detail: { kind: "parser-text", parser: "node", text: "directory unavailable" },
      },
    });
  });
});

describe("createDirectoryPort create", () => {
  it("creates the folder through the surface and reports success", () => {
    const directory = createAbsoluteRoot(DIRECTORY);
    assert(directory.outcome === "ok");
    const create = vi.fn<DirectorySurface["create"]>();

    const created = createDirectoryPort({
      directory: { list: vi.fn<DirectorySurface["list"]>(), create },
    }).create({ path: directory.value });

    expect(created).toEqual({
      outcome: "ok",
      value: undefined,
    });
    expect(create).toHaveBeenCalledExactlyOnceWith({ path: directory.value });
  });

  it("reports a folder the surface cannot create with its path and the error message", () => {
    const directory = createAbsoluteRoot(DIRECTORY);
    assert(directory.outcome === "ok");
    const create = vi
      .fn<DirectorySurface["create"]>()
      .mockThrow(new Error("read-only file system"));

    const created = createDirectoryPort({
      directory: { list: vi.fn<DirectorySurface["list"]>(), create },
    }).create({ path: directory.value });

    expect(created).toEqual({
      outcome: "failed",
      error: {
        kind: "directory-uncreatable",
        path: directory.value,
        detail: { kind: "parser-text", parser: "node", text: "read-only file system" },
      },
    });
  });
});

describe("createEntryKindPort", () => {
  it.each([
    { found: "file", kind: "file" },
    { found: "directory", kind: "directory" },
    { found: undefined, kind: "absent" },
  ] as const)("reports $kind for an entry the surface finds as $found", ({ found, kind }) => {
    const directory = createAbsoluteRoot(DIRECTORY);
    assert(directory.outcome === "ok");
    const stat = vi.fn<EntryKindSurface["stat"]>().mockReturnValue(found);

    const entryKind = createEntryKindPort({ surface: { stat } }).kindOf({ path: directory.value });

    expect(entryKind).toBe(kind);
    expect(stat).toHaveBeenCalledExactlyOnceWith({ path: directory.value });
  });

  it("reports an entry the surface cannot inspect as absent, as TypeScript's own file checks do", () => {
    const directory = createAbsoluteRoot(DIRECTORY);
    assert(directory.outcome === "ok");
    const stat = vi.fn<EntryKindSurface["stat"]>().mockThrow(new Error("permission denied"));

    const kind = createEntryKindPort({ surface: { stat } }).kindOf({ path: directory.value });

    expect(kind).toBe("absent");
  });
});
