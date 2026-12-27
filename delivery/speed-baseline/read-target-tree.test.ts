import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import type { DirectoryRemovalPort } from "./directory-removal-port.ts";
import { readTargetTree } from "./read-target-tree.ts";
import type { TargetTreePort } from "./target-tree-port.ts";
import type { TemporaryFolderPort } from "./temporary-folder-port.ts";

describe("readTargetTree", () => {
  it("allocates a directory outside the target, reads its tree without the paths it is given, and removes that directory", () => {
    const scratchFolder = createAbsoluteRoot("/tmp/hone-w12");
    assert(scratchFolder.outcome === "ok");
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");

    const write = vi.fn<TemporaryFolderPort["write"]>().mockReturnValue({
      outcome: "ok",
      value: scratchFolder.value,
    });
    const read = vi
      .fn<TargetTreePort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "4b825dc6" });
    const remove = vi
      .fn<DirectoryRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const target = readTargetTree({
      ports: { temporaryFolders: { write }, trees: { read }, directories: { remove } },
      repo: targetRoot.value,
      excluded: ["hone-records", ":(glob)**/hone.config.json"],
    });

    expect({
      target,
      created: write.mock.calls,
      read: read.mock.calls,
      removed: remove.mock.calls,
    }).toEqual({
      target: { tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] },
      created: [[{ place: "target-index", outside: "/work/large-repo" }]],
      read: [
        [
          {
            repo: "/work/large-repo",
            indexDirectory: "/tmp/hone-w12",
            excluded: ["hone-records", ":(glob)**/hone.config.json"],
          },
        ],
      ],
      removed: [[{ directory: "/tmp/hone-w12" }]],
    });
  });

  it("reports the directory when a tree read and its directory cleanup both fail", () => {
    const scratchFolder = createAbsoluteRoot("/tmp/hone-w12");
    assert(scratchFolder.outcome === "ok");
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");

    const write = vi.fn<TemporaryFolderPort["write"]>().mockReturnValue({
      outcome: "ok",
      value: scratchFolder.value,
    });
    const read = vi.fn<TargetTreePort["read"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "target-tree-unread",
        command: { kind: "exited", status: 128, output: "fatal" },
      },
    });
    const remove = vi.fn<DirectoryRemovalPort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "directory-unremoved", directory: scratchFolder.value, detail: "EPERM" },
    });

    const target = readTargetTree({
      ports: { temporaryFolders: { write }, trees: { read }, directories: { remove } },
      repo: targetRoot.value,
      excluded: [],
    });

    expect({ target, removed: remove.mock.calls }).toEqual({
      target: {
        tree: {
          outcome: "failed",
          error: {
            kind: "target-tree-unread",
            command: { kind: "exited", status: 128, output: "fatal" },
          },
        },
        leftovers: [{ kind: "directory-unremoved", directory: "/tmp/hone-w12", detail: "EPERM" }],
      },
      removed: [[{ directory: "/tmp/hone-w12" }]],
    });
  });

  it("reads no tree and removes nothing when allocation fails", () => {
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");

    const write = vi.fn<TemporaryFolderPort["write"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "target-index-directory-uncreatable", detail: "temporary root unavailable" },
    });
    const read = vi.fn<TargetTreePort["read"]>();
    const remove = vi.fn<DirectoryRemovalPort["remove"]>();

    const target = readTargetTree({
      ports: { temporaryFolders: { write }, trees: { read }, directories: { remove } },
      repo: targetRoot.value,
      excluded: [],
    });

    expect({ target, read: read.mock.calls, removed: remove.mock.calls }).toEqual({
      target: {
        tree: {
          outcome: "failed",
          error: {
            kind: "target-index-directory-uncreatable",
            detail: "temporary root unavailable",
          },
        },
        leftovers: [],
      },
      read: [],
      removed: [],
    });
  });
});
