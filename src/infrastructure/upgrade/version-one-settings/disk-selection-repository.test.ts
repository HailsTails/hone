import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { createDiskSelectionRepository } from "./disk-selection-repository.ts";

describe("createDiskSelectionRepository", () => {
  it("reads the version 1 settings file it is handed and selects its clauses", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const selectionFile = createRepoPath("config/disciplines.json");
    assert(selectionFile.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value: '{ "version": 1, "ruleSets": {}, "clauses": {}, "exclude": ["vendor"] }',
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const repository = createDiskSelectionRepository({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      fileText,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      selectionFile: selectionFile.value,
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
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({
      path: "/repo/config/disciplines.json",
    });
  });

  it("carries the read failure of the version 1 settings file it is handed", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const selectionFile = createRepoPath("config/disciplines.json");
    assert(selectionFile.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/config/disciplines.json", detail: "ENOENT" },
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const repository = createDiskSelectionRepository({
      repoRoot: repoRoot.value,
      installRoot: installRoot.value,
      moduleExtension: ".ts",
      fileText,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      selectionFile: selectionFile.value,
    });

    const reading = repository.read();

    expect(reading).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/repo/config/disciplines.json", detail: "ENOENT" },
    });
  });
});
