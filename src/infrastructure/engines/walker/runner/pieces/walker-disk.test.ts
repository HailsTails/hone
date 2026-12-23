import { describe, expect, it, vi } from "vitest";

import type { EntryKindPort } from "../../../../../application/ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { portsDisk, textsDisk } from "./walker-disk.ts";

const TEXTS_DISK = textsDisk({
  root: "/repository",
  texts: { "packages/a/tsconfig.json": "{}", "tsconfig.base.json": "{ }" },
});

describe("textsDisk", () => {
  it.each([
    { path: "/repository/packages/a/tsconfig.json", kind: "file" },
    { path: "/repository/tsconfig.base.json", kind: "file" },
    { path: "/repository/packages/a", kind: "directory" },
    { path: "/repository/packages", kind: "directory" },
    { path: "/repository", kind: "directory" },
    { path: "/repository/packages/b", kind: "absent" },
    { path: "/repository/packages/a/tsconfig", kind: "absent" },
    { path: "/elsewhere/tsconfig.base.json", kind: "absent" },
  ])("reports $path as $kind", ({ path, kind }) => {
    const entryKind = TEXTS_DISK.readKind({ path });

    expect(entryKind).toBe(kind);
  });

  it("reads the text it holds at its path under the root", () => {
    const text = TEXTS_DISK.readText({ path: "/repository/tsconfig.base.json" });

    expect(text).toEqual({
      outcome: "ok",
      value: "{ }",
    });
  });

  it("reports a path it does not hold as unreadable", () => {
    const text = TEXTS_DISK.readText({ path: "/repository/packages/a" });

    expect(text).toEqual({
      outcome: "failed",
      error: { kind: "not-a-file", path: "/repository/packages/a" },
    });
  });

  it("names its root", () => {
    expect(TEXTS_DISK.root).toBe("/repository");
  });
});

describe("portsDisk", () => {
  it("gives a Windows root with forward slashes", () => {
    const entryKind: EntryKindPort = { kindOf: vi.fn() };
    const fileText: FileTextPort = { read: vi.fn(), exists: vi.fn(), write: vi.fn() };

    const disk = portsDisk({ root: "H:\\Development\\repo", entryKind, fileText });

    expect(disk.root).toBe("H:/Development/repo");
  });

  it("asks the entry kind port for an entry's kind at the path given", () => {
    const entryKind: EntryKindPort = {
      kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory"),
    };
    const fileText: FileTextPort = { read: vi.fn(), exists: vi.fn(), write: vi.fn() };

    const disk = portsDisk({ root: "/repo", entryKind, fileText });

    const kind = disk.readKind({ path: "/repo/node_modules/@tsconfig/strictest" });

    expect(kind).toBe("directory");
    expect(entryKind.kindOf).toHaveBeenCalledExactlyOnceWith({
      path: "/repo/node_modules/@tsconfig/strictest",
    });
  });

  it("reads a file's text through the file text port", () => {
    const entryKind: EntryKindPort = { kindOf: vi.fn() };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{}" }),
      exists: vi.fn(),
      write: vi.fn(),
    };

    const disk = portsDisk({ root: "/repo", entryKind, fileText });

    const text = disk.readText({ path: "/repo/tsconfig.base.json" });

    expect(text).toEqual({ outcome: "ok", value: "{}" });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: "/repo/tsconfig.base.json" });
  });

  it("reports a file the port cannot read with the port's detail", () => {
    const entryKind: EntryKindPort = { kindOf: vi.fn() };
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/repo/x.json",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      }),
      exists: vi.fn(),
      write: vi.fn(),
    };

    const disk = portsDisk({ root: "/repo", entryKind, fileText });

    const text = disk.readText({ path: "/repo/x.json" });

    expect(text).toEqual({
      outcome: "failed",
      error: { kind: "parser-text", parser: "node", text: "EACCES" },
    });
  });

  it("names the repository root as its root", () => {
    const entryKind: EntryKindPort = { kindOf: vi.fn() };
    const fileText: FileTextPort = { read: vi.fn(), exists: vi.fn(), write: vi.fn() };

    const disk = portsDisk({ root: "/repo", entryKind, fileText });

    expect(disk.root).toBe("/repo");
  });
});
