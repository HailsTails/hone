import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import type { DirectoryRemovalPort } from "./directory-removal-port.ts";
import type { HoneCommandPort } from "./hone-command-port.ts";
import type { SampleSettingsPort } from "./sample-settings-port.ts";
import type { TargetTreePort } from "./target-tree-port.ts";
import type { TemporaryFolderPort } from "./temporary-folder-port.ts";
import { writeSideTree } from "./write-side-tree.ts";

describe("writeSideTree", () => {
  it("writes the side's own settings, then projects, records debt against the target base and projects again", () => {
    const roots = everyOk({
      entries: ["/x", "/i", "/i/hone.js", "/b"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [indexFolder, installRoot, installedEntry, baselineRoot] = roots.value;

    const settingsWrite = vi
      .fn<SampleSettingsPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: null });
    const honeRun = vi.fn<HoneCommandPort["run"]>().mockReturnValue({ outcome: "ok", value: null });

    writeSideTree({
      ports: {
        settings: { write: settingsWrite },
        honeCommands: { run: honeRun },
        temporaryFolders: {
          write: vi
            .fn<TemporaryFolderPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: indexFolder }),
        },
        trees: {
          read: vi.fn<TargetTreePort["read"]>().mockReturnValue({ outcome: "ok", value: "5d1e" }),
        },
        directories: {
          remove: vi
            .fn<DirectoryRemovalPort["remove"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
      },
      install: {
        directory: installRoot,
        command: installedEntry,
        resolvedHone: "/i/node_modules/hone",
      },
      root: baselineRoot,
      baseRevision: "a4af1c897",
    });

    expect({ settings: settingsWrite.mock.calls, hone: honeRun.mock.calls }).toEqual({
      settings: [[{ honeRoot: "/b", copy: "/i" }]],
      hone: [
        [{ command: "/i/hone.js", repo: "/i", step: { subcommand: "project" } }],
        [
          {
            command: "/i/hone.js",
            repo: "/i",
            step: { subcommand: "record-debt", baseRevision: "a4af1c897" },
          },
        ],
        [{ command: "/i/hone.js", repo: "/i", step: { subcommand: "project" } }],
      ],
    });
  });

  it("reads the install's whole tree through a temporary index, then removes the index", () => {
    const roots = everyOk({
      entries: [
        "/tmp/hone-i7",
        "/work/install",
        "/work/install/hone.js",
        "/work/baseline",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [indexFolder, installRoot, installedEntry, baselineRoot] = roots.value;

    const folderWrite = vi
      .fn<TemporaryFolderPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: indexFolder });
    const treesRead = vi
      .fn<TargetTreePort["read"]>()
      .mockReturnValue({ outcome: "ok", value: "5d1e0a2c" });
    const remove = vi
      .fn<DirectoryRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: null });

    const side = writeSideTree({
      ports: {
        settings: {
          write: vi
            .fn<SampleSettingsPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
        honeCommands: {
          run: vi.fn<HoneCommandPort["run"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        temporaryFolders: { write: folderWrite },
        trees: { read: treesRead },
        directories: { remove },
      },
      install: {
        directory: installRoot,
        command: installedEntry,
        resolvedHone: "/work/install/node_modules/hone",
      },
      root: baselineRoot,
      baseRevision: "a4af1c897",
    });

    expect({
      side,
      folders: folderWrite.mock.calls,
      read: treesRead.mock.calls,
      removed: remove.mock.calls,
    }).toEqual({
      side: { tree: { outcome: "ok", value: "5d1e0a2c" }, leftovers: [] },
      folders: [[{ place: "target-index", outside: "/work/install" }]],
      read: [[{ repo: "/work/install", indexDirectory: "/tmp/hone-i7", excluded: [] }]],
      removed: [[{ directory: "/tmp/hone-i7" }]],
    });
  });

  it("returns the index folder's failure, reading no tree and removing nothing", () => {
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/b"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, baselineRoot] = roots.value;

    const treesRead = vi.fn<TargetTreePort["read"]>();
    const remove = vi.fn<DirectoryRemovalPort["remove"]>();

    const side = writeSideTree({
      ports: {
        settings: {
          write: vi
            .fn<SampleSettingsPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
        honeCommands: {
          run: vi.fn<HoneCommandPort["run"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        temporaryFolders: {
          write: vi.fn<TemporaryFolderPort["write"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "target-index-directory-uncreatable", detail: "EACCES" },
          }),
        },
        trees: { read: treesRead },
        directories: { remove },
      },
      install: { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" },
      root: baselineRoot,
      baseRevision: "a4af1c897",
    });

    expect({ side, reads: treesRead.mock.calls, removed: remove.mock.calls }).toEqual({
      side: {
        tree: {
          outcome: "failed",
          error: { kind: "target-index-directory-uncreatable", detail: "EACCES" },
        },
        leftovers: [],
      },
      reads: [],
      removed: [],
    });
  });

  it("stops at the first hone command that fails, and reads no tree", () => {
    const roots = everyOk({
      entries: ["/work/install", "/work/install/hone.js", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, honeRoot] = roots.value;

    const honeRun = vi
      .fn<HoneCommandPort["run"]>()
      .mockReturnValueOnce({ outcome: "ok", value: null })
      .mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "hone-command-failed",
          subcommand: "record-debt",
          command: { kind: "exited", status: 2, output: "refused" },
        },
      });
    const treesRead = vi.fn<TargetTreePort["read"]>();

    const side = writeSideTree({
      ports: {
        settings: {
          write: vi
            .fn<SampleSettingsPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
        honeCommands: { run: honeRun },
        temporaryFolders: { write: vi.fn<TemporaryFolderPort["write"]>() },
        trees: { read: treesRead },
        directories: { remove: vi.fn<DirectoryRemovalPort["remove"]>() },
      },
      install: {
        directory: installRoot,
        command: installedEntry,
        resolvedHone: "/work/install/node_modules/hone",
      },
      root: honeRoot,
      baseRevision: "a4af1c897",
    });

    expect({ side, runs: honeRun.mock.calls.length, reads: treesRead.mock.calls }).toEqual({
      side: {
        tree: {
          outcome: "failed",
          error: {
            kind: "hone-command-failed",
            subcommand: "record-debt",
            command: { kind: "exited", status: 2, output: "refused" },
          },
        },
        leftovers: [],
      },
      runs: 2,
      reads: [],
    });
  });

  it("runs no hone command when the side's settings cannot be written", () => {
    const roots = everyOk({
      entries: ["/work/install", "/work/install/hone.js", "/work/baseline"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, baselineRoot] = roots.value;

    const honeRun = vi.fn<HoneCommandPort["run"]>();

    const side = writeSideTree({
      ports: {
        settings: {
          write: vi.fn<SampleSettingsPort["write"]>().mockReturnValue({
            outcome: "failed",
            error: {
              kind: "sample-settings-unread",
              path: "/work/baseline/delivery/speed-baseline/sample-settings.json",
              detail: "ENOENT",
            },
          }),
        },
        honeCommands: { run: honeRun },
        temporaryFolders: { write: vi.fn<TemporaryFolderPort["write"]>() },
        trees: { read: vi.fn<TargetTreePort["read"]>() },
        directories: { remove: vi.fn<DirectoryRemovalPort["remove"]>() },
      },
      install: {
        directory: installRoot,
        command: installedEntry,
        resolvedHone: "/work/install/node_modules/hone",
      },
      root: baselineRoot,
      baseRevision: "a4af1c897",
    });

    expect({ side, runs: honeRun.mock.calls }).toEqual({
      side: {
        tree: {
          outcome: "failed",
          error: {
            kind: "sample-settings-unread",
            path: "/work/baseline/delivery/speed-baseline/sample-settings.json",
            detail: "ENOENT",
          },
        },
        leftovers: [],
      },
      runs: [],
    });
  });

  it("keeps the tree and reports the index directory it could not remove", () => {
    const roots = everyOk({
      entries: ["/tmp/hone-i7", "/work/install", "/work/install/hone.js", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [indexFolder, installRoot, installedEntry, honeRoot] = roots.value;

    const side = writeSideTree({
      ports: {
        settings: {
          write: vi
            .fn<SampleSettingsPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: null }),
        },
        honeCommands: {
          run: vi.fn<HoneCommandPort["run"]>().mockReturnValue({ outcome: "ok", value: null }),
        },
        temporaryFolders: {
          write: vi
            .fn<TemporaryFolderPort["write"]>()
            .mockReturnValue({ outcome: "ok", value: indexFolder }),
        },
        trees: {
          read: vi
            .fn<TargetTreePort["read"]>()
            .mockReturnValue({ outcome: "ok", value: "5d1e0a2c" }),
        },
        directories: {
          remove: vi.fn<DirectoryRemovalPort["remove"]>().mockReturnValue({
            outcome: "failed",
            error: { kind: "directory-unremoved", directory: indexFolder, detail: "EBUSY" },
          }),
        },
      },
      install: {
        directory: installRoot,
        command: installedEntry,
        resolvedHone: "/work/install/node_modules/hone",
      },
      root: honeRoot,
      baseRevision: "a4af1c897",
    });

    expect(side).toEqual({
      tree: { outcome: "ok", value: "5d1e0a2c" },
      leftovers: [{ kind: "directory-unremoved", directory: "/tmp/hone-i7", detail: "EBUSY" }],
    });
  });
});
