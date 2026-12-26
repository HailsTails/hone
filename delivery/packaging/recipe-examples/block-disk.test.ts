import { describe, expect, it, vi } from "vitest";

import type { EntryKindPort } from "../../../src/application/ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { createBlockEntryKind, createBlockFileText } from "./block-disk.ts";

describe("createBlockFileText", () => {
  it.each([
    { name: "the path it was written at", asked: "C:\\repo\\recipe-example\\tsconfig.json" },
    { name: "the same path with forward slashes", asked: "C:/repo/recipe-example/tsconfig.json" },
  ])("reads a block file's text at $name", ({ asked }) => {
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const read = createBlockFileText({
      fileText,
      texts: [{ path: "C:\\repo\\recipe-example\\tsconfig.json", text: '{ "files": [] }\n' }],
    }).read({ path: asked });

    expect(read).toEqual({ outcome: "ok", value: '{ "files": [] }\n' });
  });

  it("reads any other path through the file text port", () => {
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "export {};\n" }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const read = createBlockFileText({
      fileText,
      texts: [{ path: "C:\\repo\\recipe-example\\tsconfig.json", text: '{ "files": [] }\n' }],
    }).read({ path: "C:/repo/recipe-example/tsconfig.app.json" });

    expect(read).toEqual({ outcome: "ok", value: "export {};\n" });
  });
});

describe("createBlockEntryKind", () => {
  it.each([
    { name: "the path it was written at", asked: "C:\\repo\\recipe-example\\tsconfig.app.json" },
    {
      name: "the same path with forward slashes",
      asked: "C:/repo/recipe-example/tsconfig.app.json",
    },
  ])("finds a block file at $name", ({ asked }) => {
    const entryKind: EntryKindPort = {
      kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("absent"),
    };

    const kind = createBlockEntryKind({
      entryKind,
      texts: [{ path: "C:\\repo\\recipe-example\\tsconfig.app.json", text: '{ "files": [] }\n' }],
    }).kindOf({ path: asked });

    expect(kind).toBe("file");
  });

  it("asks the entry kind port about any other path", () => {
    const entryKind: EntryKindPort = {
      kindOf: vi.fn<EntryKindPort["kindOf"]>().mockReturnValue("directory"),
    };

    const kind = createBlockEntryKind({
      entryKind,
      texts: [{ path: "C:\\repo\\recipe-example\\tsconfig.app.json", text: '{ "files": [] }\n' }],
    }).kindOf({ path: "C:/repo/recipe-example" });

    expect(kind).toBe("directory");
  });
});
