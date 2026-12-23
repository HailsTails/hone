import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { readRunSettings } from "./run-settings-reader.ts";

describe("readRunSettings", () => {
  it("reads the run settings of the version 1 settings file it is handed, without resolving its clauses", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const selectionFile = createRepoPath("config/disciplines.json");
    assert(selectionFile.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: '{ "version": 1, "ruleSets": {}, "clauses": { "CD-14#class-syntax": "walker" } }',
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const settings = readRunSettings({
      fileText,
      repoRoot: repoRoot.value,
      selectionFile: selectionFile.value,
    });

    expect(settings).toEqual({
      outcome: "ok",
      value: { reportOutput: "full", assessment: { forfeiture: "this-run" } },
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({
      path: "/repo/config/disciplines.json",
    });
  });

  it("is file-unreadable when the version 1 settings file cannot be read, so no default output is guessed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const selectionFile = createRepoPath("config/disciplines.json");
    assert(selectionFile.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/repo/config/disciplines.json",
          detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
        },
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const settings = readRunSettings({
      fileText,
      repoRoot: repoRoot.value,
      selectionFile: selectionFile.value,
    });

    expect(settings).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: "/repo/config/disciplines.json",
        detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
    });
  });
});
