import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { type LinesReader, createLinesReader, sourceLinesFor } from "./source-lines.ts";

const FILE = "src/a.ts";

const path = createPathPort({ flavour: "posix", workingDirectory: () => "/elsewhere" });

const readerAnswering = (answer: ReturnType<LinesReader>) =>
  vi.fn<LinesReader>().mockReturnValue(answer);

describe("sourceLinesFor", () => {
  it("reads no source for a file with no rule hit", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const readLines = readerAnswering({ outcome: "ok", value: ["first;"] });

    const lines = sourceLinesFor({ file: filePath.value, ruleHits: [], readLines });

    expect(lines).toEqual({
      outcome: "ok",
      value: [],
    });
    expect(readLines).not.toHaveBeenCalled();
  });

  it("reads a file's source once however many rule hits it has", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const readLines = readerAnswering({ outcome: "ok", value: ["first;", "second;", "third;"] });

    const lines = sourceLinesFor({
      file: filePath.value,
      ruleHits: [{ line: 1 }, { line: 2 }, { line: 3 }],
      readLines,
    });

    expect(lines).toEqual({
      outcome: "ok",
      value: ["first;", "second;", "third;"],
    });
    expect(readLines.mock.calls).toEqual([[{ file: filePath.value }]]);
  });

  it("passes on a source read that fails", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const readLines = readerAnswering({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file: filePath.value,
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });

    const lines = sourceLinesFor({
      file: filePath.value,
      ruleHits: [{ line: 1 }],
      readLines,
    });

    expect(lines).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file: filePath.value,
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
  });
});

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
        error: {
          kind: "unreadable",
          path: "/repo/src/a.ts",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const readLines = createLinesReader({ fileText, path, repoRoot: repoRoot.value });

    const lines = readLines({ file: filePath.value });

    expect(lines).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file: filePath.value,
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
  });
});
