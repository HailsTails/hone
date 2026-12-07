import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../domain/repository/absolute-path.ts";
import { everyOk } from "../domain/settings/every-ok.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { createDiskSelectionRepository } from "./selection-repository.ts";

const ROOTS = ["/repo", "/install"] as const;

describe("createDiskSelectionRepository", () => {
  it("reads the disciplines.json at the repository root and selects its clauses", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: '{ "version": 1, "ruleSets": {}, "clauses": {}, "exclude": ["vendor"] }',
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const repository = createDiskSelectionRepository({
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      fileText,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const reading = repository.read();

    expect(reading).toEqual({
      outcome: "ok",
      value: {
        selection: { selected: [], uncovered: [], notAdopted: [], notRun: [], editions: [] },
        bindings: [],
        eslintConfigRoots: [],
        clauseRoots: [],
        excluded: ["vendor"],
        fileExceptionWhyChains: "required",
      },
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: "/repo/disciplines.json" });
  });

  it("carries the read failure of the disciplines.json at the repository root", () => {
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/disciplines.json", detail: "ENOENT" },
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const repository = createDiskSelectionRepository({
      repoRoot,
      installRoot,
      moduleExtension: ".ts",
      fileText,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
    });

    const reading = repository.read();

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/disciplines.json", detail: "ENOENT" },
    });
  });
});
