import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createPathPort } from "../node/path-port.ts";
import { readRunSettings } from "./run-settings-reader.ts";

describe("readRunSettings", () => {
  it("reads the run settings of a disciplines.json without resolving its clauses", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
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
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      repoRoot: repoRoot.value,
    });

    expect(settings).toEqual({
      outcome: "ok",
      value: { reportOutput: "full", assessment: { forfeiture: "this-run" } },
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: "/repo/disciplines.json" });
  });

  it("is file-unreadable when disciplines.json cannot be read, so no default output is guessed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/disciplines.json", detail: "ENOENT" },
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const settings = readRunSettings({
      fileText,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      repoRoot: repoRoot.value,
    });

    expect(settings).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/disciplines.json", detail: "ENOENT" },
    });
  });
});
