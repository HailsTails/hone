import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../src/application/ports/file-system/directory-port.ts";
import type { DirectoryTreePort } from "../../src/application/ports/file-system/directory-tree-port.ts";
import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import type { ReadModuleImports } from "./module-imports.ts";
import { createRepositoryImportsReader, readSourceImports } from "./source-imports.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("readSourceImports", () => {
  it("reads the imports of each source file, a file with none included", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const list = vi.fn<DirectoryPort["list"]>().mockReturnValue({
      outcome: "ok",
      value: [
        { name: "a.ts", kind: "file" },
        { name: "b.ts", kind: "file" },
      ],
    });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "first text" })
      .mockReturnValueOnce({ outcome: "ok", value: "second text" });
    const readModuleImports = vi
      .fn<ReadModuleImports>()
      .mockReturnValueOnce([{ specifier: "zod", kind: "import", form: "value", names: ["z"] }])
      .mockReturnValueOnce([]);

    const sources = readSourceImports({
      repoRoot: repoRoot.value,
      directory: { list },
      directoryTree: { list: vi.fn<DirectoryTreePort["list"]>() },
      fileText: { read },
      path: PATH,
      readModuleImports,
    });

    expect(sources).toEqual({
      outcome: "ok",
      value: [
        {
          file: "a.ts",
          imports: [{ specifier: "zod", kind: "import", form: "value", names: ["z"] }],
        },
        { file: "b.ts", imports: [] },
      ],
    });
    expect(read.mock.calls).toEqual([[{ path: "/repo/a.ts" }], [{ path: "/repo/b.ts" }]]);
    expect(readModuleImports.mock.calls).toEqual([
      [{ file: "a.ts", text: "first text" }],
      [{ file: "b.ts", text: "second text" }],
    ]);
  });

  it("fails with the file it cannot read and its read failure", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const list = vi.fn<DirectoryPort["list"]>().mockReturnValue({
      outcome: "ok",
      value: [{ name: "a.ts", kind: "file" }],
    });
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unreadable",
        path: "/repo/a.ts",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });

    const sources = readSourceImports({
      repoRoot: repoRoot.value,
      directory: { list },
      directoryTree: { list: vi.fn<DirectoryTreePort["list"]>() },
      fileText: { read },
      path: PATH,
      readModuleImports: vi.fn<ReadModuleImports>(),
    });

    expect(sources).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unread",
        file: "a.ts",
        failure: {
          kind: "unreadable",
          path: "/repo/a.ts",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
    });
  });

  it("fails when the source files cannot be listed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const list = vi.fn<DirectoryPort["list"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "directory-unreadable",
        path: repoRoot.value,
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });

    const sources = readSourceImports({
      repoRoot: repoRoot.value,
      directory: { list },
      directoryTree: { list: vi.fn<DirectoryTreePort["list"]>() },
      fileText: { read: vi.fn<FileTextPort["read"]>() },
      path: PATH,
      readModuleImports: vi.fn<ReadModuleImports>(),
    });

    expect(sources).toEqual({
      outcome: "failed",
      error: {
        kind: "root-unlisted",
        failure: {
          kind: "directory-unreadable",
          path: "/repo",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
    });
  });
});

describe("createRepositoryImportsReader when TypeScript cannot be loaded", () => {
  it("fails with each of the loader's failures", async () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const load = vi
      .fn<Parameters<typeof createRepositoryImportsReader>[0]["load"]>()
      .mockResolvedValue({
        outcome: "failed",
        error: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
          {
            kind: "plugin-conflict",
            detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
          },
        ],
      });
    const readImports = createRepositoryImportsReader({ load });

    const sources = await readImports({ repoRoot: repoRoot.value });

    expect(sources).toEqual({
      outcome: "failed",
      error: {
        kind: "parser-unloaded",
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
          {
            kind: "plugin-conflict",
            detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
          },
        ],
      },
    });
  });
});
