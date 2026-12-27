import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createLinesReader } from "./source-lines.ts";

const FILE = "src/a.ts";

const path = createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" });

describe("createLinesReader", () => {
  it("reads the file under the repository root and splits it on every line break", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: "first;\r\nsecond;\nthird;\rfourth;\u2028fifth;\u2029sixth;",
    });
    const fileText: FileTextPort = {
      read,
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const readLines = createLinesReader({ fileText, path, repoRoot: repoRoot.value });

    const lines = readLines({ file: filePath.value });

    expect(lines).toEqual({
      outcome: "ok",
      value: ["first;", "second;", "third;", "fourth;", "fifth;", "sixth;"],
    });
    expect(read.mock.calls).toEqual([[{ path: "/repo/src/a.ts" }]]);
  });

  it("reads a file it cannot read as file-unreadable, naming the file", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/src/a.ts", detail: "EACCES" },
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const readLines = createLinesReader({ fileText, path, repoRoot: repoRoot.value });

    const lines = readLines({ file: filePath.value });

    expect(lines).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: filePath.value, detail: "EACCES" },
    });
  });
});
