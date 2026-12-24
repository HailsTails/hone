import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { withShownPaths } from "./shown-command-paths.ts";

describe("withShownPaths", () => {
  it("shows a failed command's path relative to the repository", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>(),
      read: vi.fn<FileTextPort["read"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const shown = withShownPaths({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      fileText,
      repoRoot: repoRoot.value,
      installRoot: {
        outcome: "failed",
        error: { kind: "unexpected-error", detail: "no install root" },
      },
      run: {
        outcome: "failed",
        error: { kind: "file-unreadable", path: "/repo/hone.config.json", detail: "ENOENT" },
      },
    });

    expect(shown).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "hone.config.json", detail: "ENOENT" },
    });
  });

  it("gives back a command that ran", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>(),
      read: vi.fn<FileTextPort["read"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const shown = withShownPaths({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      fileText,
      repoRoot: repoRoot.value,
      installRoot: {
        outcome: "failed",
        error: { kind: "unexpected-error", detail: "no install root" },
      },
      run: { outcome: "ok", value: "ran" },
    });

    expect(shown).toEqual({ outcome: "ok", value: "ran" });
  });
});
