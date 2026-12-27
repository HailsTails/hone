import { assert, describe, expect, it, vi } from "vitest";

import type { PlacedEntry } from "../../../domain/records/discipline-exceptions/exception-entry.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ExceptionRepository } from "../../ports/records/exception-repository.ts";
import { createFoundTreeExceptions } from "./found-tree-exceptions.ts";

const ENTRY: PlacedEntry["entry"] = {
  kind: "file-carve-out",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "legacy loop",
};

const createPlaced = (file: RepoPath): PlacedEntry => ({
  place: { layout: "single-file", file, index: 0 },
  entry: ENTRY,
});

const createReadingRepository = (request: {
  readonly read: ReturnType<ExceptionRepository["read"]>;
}): ExceptionRepository => ({
  read: vi.fn<ExceptionRepository["read"]>().mockReturnValue(request.read),
  add: vi.fn<ExceptionRepository["add"]>(),
  remove: vi.fn<ExceptionRepository["remove"]>(),
  moveToSplitLayout: vi.fn<ExceptionRepository["moveToSplitLayout"]>(),
});

describe("createFoundTreeExceptions, the version 1 entries at the tree the upgrade found", () => {
  it("gives the entries of the working tree as the entries at the base", () => {
    const file = createRepoPath("discipline-exceptions.json");
    assert(file.outcome === "ok");
    const placed = createPlaced(file.value);
    const repository = createReadingRepository({ read: { outcome: "ok", value: [placed] } });

    const atBase = createFoundTreeExceptions({ repository }).readAt();

    expect(atBase).toEqual({ outcome: "ok", value: [ENTRY] });
  });

  it("carries the whole failure when the working tree's entries cannot be read", () => {
    const failure: LoadFailure = {
      kind: "file-unreadable",
      path: "discipline-exceptions.json",
      detail: "EACCES",
    };
    const repository = createReadingRepository({ read: { outcome: "failed", error: failure } });

    const exceptions = createFoundTreeExceptions({ repository }).readAt();

    expect(exceptions).toEqual({
      outcome: "failed",
      error: {
        kind: "found-tree-records-unreadable",
        failure,
      },
    });
  });

  it("reads the working tree's own entries as they are", () => {
    const file = createRepoPath("discipline-exceptions.json");
    assert(file.outcome === "ok");
    const placed = createPlaced(file.value);
    const repository = createReadingRepository({ read: { outcome: "ok", value: [placed] } });

    const exceptions = createFoundTreeExceptions({ repository }).read();

    expect(exceptions).toEqual({
      outcome: "ok",
      value: [placed],
    });
  });
});
