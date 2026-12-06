import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { type WriteSideTreeStage, writeSideTrees } from "./write-side-trees.ts";

describe("writeSideTrees", () => {
  it("writes the baseline's tree from its own root, then the head's from its own", () => {
    const roots = everyOk({
      entries: [
        "/work/hone-speed-baseline",
        "/work/hone-speed-baseline/hone.js",
        "/work/hone-speed-head",
        "/work/hone-speed-head/hone.js",
        "/work/baseline",
        "/work/hone",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baselineTree, baselineEntry, headTree, headEntry, baselineRoot, honeRoot] = roots.value;

    const baselineInstall = {
      directory: baselineTree,
      command: baselineEntry,
      resolvedHone: "/work/hone-speed-baseline/node_modules/hone",
    };
    const headInstall = {
      directory: headTree,
      command: headEntry,
      resolvedHone: "/work/hone-speed-head/node_modules/hone",
    };
    const writeSideTree = vi
      .fn<WriteSideTreeStage>()
      .mockReturnValueOnce({ tree: { outcome: "ok", value: "5d1e0a2c" }, leftovers: [] })
      .mockReturnValueOnce({ tree: { outcome: "ok", value: "9a7f3b10" }, leftovers: [] });

    const trees = writeSideTrees({
      writeSideTree,
      installs: { baseline: baselineInstall, head: headInstall },
      roots: { baseline: baselineRoot, head: honeRoot },
      baseRevision: "a4af1c897",
    });

    expect({ trees, written: writeSideTree.mock.calls }).toEqual({
      trees: {
        trees: { outcome: "ok", value: { baseline: "5d1e0a2c", head: "9a7f3b10" } },
        leftovers: [],
      },
      written: [
        [{ install: baselineInstall, root: "/work/baseline", baseRevision: "a4af1c897" }],
        [{ install: headInstall, root: "/work/hone", baseRevision: "a4af1c897" }],
      ],
    });
  });

  it("names the baseline, and writes no head tree, when the baseline's tree cannot be written", () => {
    const roots = everyOk({
      entries: ["/work/install", "/work/install/hone.js", "/work/baseline", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, baselineRoot, honeRoot] = roots.value;

    const install = {
      directory: installRoot,
      command: installedEntry,
      resolvedHone: "/work/install/node_modules/hone",
    };
    const writeSideTree = vi.fn<WriteSideTreeStage>().mockReturnValue({
      tree: {
        outcome: "failed",
        error: {
          kind: "sample-settings-unread",
          path: "/work/baseline/delivery/speed-baseline/sample-settings.json",
          detail: "ENOENT",
        },
      },
      leftovers: [],
    });

    const trees = writeSideTrees({
      writeSideTree,
      installs: { baseline: install, head: install },
      roots: { baseline: baselineRoot, head: honeRoot },
      baseRevision: "a4af1c897",
    });

    expect({ trees, calls: writeSideTree.mock.calls.length }).toEqual({
      trees: {
        trees: {
          outcome: "failed",
          error: {
            side: "baseline",
            failure: {
              kind: "sample-settings-unread",
              path: "/work/baseline/delivery/speed-baseline/sample-settings.json",
              detail: "ENOENT",
            },
          },
        },
        leftovers: [],
      },
      calls: 1,
    });
  });

  it("names the head, with both sides' leftovers, when the head's tree cannot be written", () => {
    const roots = everyOk({
      entries: [
        "/work/install",
        "/work/install/hone.js",
        "/tmp/b",
        "/tmp/h",
        "/work/baseline",
        "/work/hone",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, baselineTarball, headTarball, baselineRoot, honeRoot] =
      roots.value;

    const install = {
      directory: installRoot,
      command: installedEntry,
      resolvedHone: "/work/install/node_modules/hone",
    };
    const writeSideTree = vi
      .fn<WriteSideTreeStage>()
      .mockReturnValueOnce({
        tree: { outcome: "ok", value: "5d1e0a2c" },
        leftovers: [{ kind: "directory-unremoved", directory: baselineTarball, detail: "EBUSY" }],
      })
      .mockReturnValueOnce({
        tree: {
          outcome: "failed",
          error: {
            kind: "hone-command-failed",
            subcommand: "project",
            command: { kind: "unlaunched", detail: "ENOENT" },
          },
        },
        leftovers: [{ kind: "directory-unremoved", directory: headTarball, detail: "EPERM" }],
      });

    const trees = writeSideTrees({
      writeSideTree,
      installs: { baseline: install, head: install },
      roots: { baseline: baselineRoot, head: honeRoot },
      baseRevision: "a4af1c897",
    });

    expect(trees).toEqual({
      trees: {
        outcome: "failed",
        error: {
          side: "head",
          failure: {
            kind: "hone-command-failed",
            subcommand: "project",
            command: { kind: "unlaunched", detail: "ENOENT" },
          },
        },
      },
      leftovers: [
        { kind: "directory-unremoved", directory: "/tmp/b", detail: "EBUSY" },
        { kind: "directory-unremoved", directory: "/tmp/h", detail: "EPERM" },
      ],
    });
  });
});
