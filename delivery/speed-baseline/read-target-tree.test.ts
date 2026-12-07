import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import type { DirectoryRemovalPort } from "./directory-removal-port.ts";
import { readTargetTree } from "./read-target-tree.ts";
import type { TargetTreePort } from "./target-tree-port.ts";
import type { TemporaryFolderPort } from "./temporary-folder-port.ts";

describe("readTargetTree", () => {
  it("allocates a directory outside the target, reads its tree, and removes that directory", () => {
    const roots = everyOk({
      entries: ["/tmp/hone-w12", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [temporaryFolder, repoRoot] = roots.value;
    const write = vi.fn<TemporaryFolderPort["write"]>().mockReturnValue({
      outcome: "ok",
      value: temporaryFolder,
    });
    const read = vi
      .fn<TargetTreePort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "4b825dc6" });
    const remove = vi
      .fn<DirectoryRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const target = readTargetTree({
      ports: {
        temporaryFolders: { write },
        trees: { read },
        directories: { remove },
      },
      repo: repoRoot,
    });

    expect({
      target,
      created: write.mock.calls,
      read: read.mock.calls,
      removed: remove.mock.calls,
    }).toEqual({
      target: { tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] },
      created: [[{ place: "target-index", outside: "/work/large-repo" }]],
      read: [[{ repo: "/work/large-repo", indexDirectory: "/tmp/hone-w12" }]],
      removed: [[{ directory: "/tmp/hone-w12" }]],
    });
  });

  it("reports the directory when a tree read and its directory cleanup both fail", () => {
    const roots = everyOk({
      entries: ["/tmp/hone-w12", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [temporaryFolder, repoRoot] = roots.value;
    const write = vi.fn<TemporaryFolderPort["write"]>().mockReturnValue({
      outcome: "ok",
      value: temporaryFolder,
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
      error: {
        kind: "directory-unremoved",
        directory: temporaryFolder,
        detail: "EPERM",
      },
    });

    const target = readTargetTree({
      ports: {
        temporaryFolders: { write },
        trees: { read },
        directories: { remove },
      },
      repo: repoRoot,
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
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const write = vi.fn<TemporaryFolderPort["write"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "target-index-directory-uncreatable", detail: "temporary root unavailable" },
    });
    const read = vi.fn<TargetTreePort["read"]>();
    const remove = vi.fn<DirectoryRemovalPort["remove"]>();

    const target = readTargetTree({
      ports: {
        temporaryFolders: { write },
        trees: { read },
        directories: { remove },
      },
      repo: repoRoot.value,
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
