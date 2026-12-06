import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import type { DirectoryRemovalPort } from "./directory-removal-port.ts";
import { readTargetTree } from "./read-target-tree.ts";
import type { TargetTreePort } from "./target-tree-port.ts";
import type { TemporaryFolderPort } from "./temporary-folder-port.ts";

describe("readTargetTree", () => {
  it("allocates a directory outside the target, reads its tree without the formatted files, and removes that directory", () => {
    const roots = everyOk({
      entries: ["/tmp/hone-w12", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [scratchFolder, targetRoot] = roots.value;

    const write = vi.fn<TemporaryFolderPort["write"]>().mockReturnValue({
      outcome: "ok",
      value: scratchFolder,
    });
    const read = vi
      .fn<TargetTreePort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "4b825dc6" });
    const remove = vi
      .fn<DirectoryRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const target = readTargetTree({
      ports: { temporaryFolders: { write }, trees: { read }, directories: { remove } },
      repo: targetRoot,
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
            excluded: [
              "hone-records",
              ":(glob)**/hone.config.json",
              ":(glob)**/hone.oxlint.json",
              ":(glob)**/hone.eslint.mjs",
              ":(glob)**/hone.eslint.d.mts",
              ":(glob)**/hone.eslint.ts",
            ],
          },
        ],
      ],
      removed: [[{ directory: "/tmp/hone-w12" }]],
    });
  });

  it("reports the directory when a tree read and its directory cleanup both fail", () => {
    const roots = everyOk({
      entries: ["/tmp/hone-w12", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [scratchFolder, targetRoot] = roots.value;

    const write = vi.fn<TemporaryFolderPort["write"]>().mockReturnValue({
      outcome: "ok",
      value: scratchFolder,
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
      error: { kind: "directory-unremoved", directory: scratchFolder, detail: "EPERM" },
    });

    const target = readTargetTree({
      ports: { temporaryFolders: { write }, trees: { read }, directories: { remove } },
      repo: targetRoot,
    });

    expect({ target, removed: remove.mock.calls }).toEqual({
      target: {
        tree: {
          outcome: "failed",
          error: {
            side: "target",
            failure: {
              kind: "target-tree-unread",
              command: { kind: "exited", status: 128, output: "fatal" },
            },
          },
        },
        leftovers: [{ kind: "directory-unremoved", directory: "/tmp/hone-w12", detail: "EPERM" }],
      },
      removed: [[{ directory: "/tmp/hone-w12" }]],
    });
  });

  it("reads no tree and removes nothing when allocation fails", () => {
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const write = vi.fn<TemporaryFolderPort["write"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "target-index-directory-uncreatable", detail: "temporary root unavailable" },
    });
    const read = vi.fn<TargetTreePort["read"]>();
    const remove = vi.fn<DirectoryRemovalPort["remove"]>();

    const target = readTargetTree({
      ports: { temporaryFolders: { write }, trees: { read }, directories: { remove } },
      repo: targetRoot,
    });

    expect({ target, read: read.mock.calls, removed: remove.mock.calls }).toEqual({
      target: {
        tree: {
          outcome: "failed",
          error: {
            side: "target",
            failure: {
              kind: "target-index-directory-uncreatable",
              detail: "temporary root unavailable",
            },
          },
        },
        leftovers: [],
      },
      read: [],
      removed: [],
    });
  });
});
