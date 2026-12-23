import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { type WriteSideTreeStage, writeSideTrees } from "./write-side-trees.ts";

const SAMPLE_SETTINGS = "delivery/speed-baseline/oxlint-sample-settings.json";

const UNLAUNCHED_PROJECT = {
  kind: "hone-command-failed",
  subcommand: "project",
  command: { kind: "unlaunched", detail: "ENOENT" },
} as const;

describe("writeSideTrees", () => {
  it("writes the baseline's tree from its own root, then the head's from its own", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: [
        "/bi",
        "/bi/hone.js",
        "/hi",
        "/hi/hone.js",
        "/work/baseline",
        "/work/hone",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baselineInstallRoot, baselineEntry, headInstallRoot, headEntry, baselineRoot, honeRoot] =
      roots.value;
    const baselineInstall = {
      directory: baselineInstallRoot,
      command: baselineEntry,
      resolvedHone: "/b",
    };
    const headInstall = { directory: headInstallRoot, command: headEntry, resolvedHone: "/h" };
    const writeSideTree = vi
      .fn<WriteSideTreeStage>()
      .mockReturnValueOnce({ tree: { outcome: "ok", value: "5d1e0a2c" }, leftovers: [] })
      .mockReturnValueOnce({ tree: { outcome: "ok", value: "9a7f3b10" }, leftovers: [] });

    const trees = writeSideTrees({
      writeSideTree,
      installs: { baseline: baselineInstall, head: headInstall },
      roots: { baseline: baselineRoot, head: honeRoot },
      sample,
    });

    expect({ trees, written: writeSideTree.mock.calls }).toEqual({
      trees: {
        trees: { outcome: "ok", value: { baseline: "5d1e0a2c", head: "9a7f3b10" } },
        leftovers: [],
      },
      written: [
        [
          {
            install: baselineInstall,
            root: "/work/baseline",
            sample,
          },
        ],
        [
          {
            install: headInstall,
            root: "/work/hone",
            sample,
          },
        ],
      ],
    });
  });

  it("names the baseline, and writes no head tree, when the baseline's tree cannot be written", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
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
          detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
        },
      },
      leftovers: [],
    });

    const trees = writeSideTrees({
      writeSideTree,
      installs: { baseline: install, head: install },
      roots: { baseline: baselineRoot, head: honeRoot },
      sample,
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
              detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
            },
          },
        },
        leftovers: [],
      },
      calls: 1,
    });
  });

  it("names the head when the head's tree cannot be written", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/i", "/b", "/h", "/i/hone.js"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, baselineRoot, honeRoot, installedEntry] = roots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };
    const writeSideTree = vi
      .fn<WriteSideTreeStage>()
      .mockReturnValueOnce({ tree: { outcome: "ok", value: "5d1e0a2c" }, leftovers: [] })
      .mockReturnValueOnce({
        tree: { outcome: "failed", error: UNLAUNCHED_PROJECT },
        leftovers: [],
      });

    const trees = writeSideTrees({
      writeSideTree,
      installs: { baseline: install, head: install },
      roots: { baseline: baselineRoot, head: honeRoot },
      sample,
    });

    expect(trees).toEqual({
      trees: { outcome: "failed", error: { side: "head", failure: UNLAUNCHED_PROJECT } },
      leftovers: [],
    });
  });

  it("hands back both sides' leftovers, the baseline's first, when the head's tree fails", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/i", "/x", "/y", "/b", "/h", "/i/hone.js"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, baselineIndex, headIndex, baselineRoot, honeRoot, installedEntry] =
      roots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };
    const writeSideTree = vi
      .fn<WriteSideTreeStage>()
      .mockReturnValueOnce({
        tree: { outcome: "ok", value: "5d1e0a2c" },
        leftovers: [
          {
            kind: "directory-unremoved",
            directory: baselineIndex,
            detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
          },
        ],
      })
      .mockReturnValueOnce({
        tree: { outcome: "failed", error: UNLAUNCHED_PROJECT },
        leftovers: [
          {
            kind: "directory-unremoved",
            directory: headIndex,
            detail: { kind: "parser-text", parser: "node", text: "EPERM" },
          },
        ],
      });

    const trees = writeSideTrees({
      writeSideTree,
      installs: { baseline: install, head: install },
      roots: { baseline: baselineRoot, head: honeRoot },
      sample,
    });

    expect(trees.leftovers).toEqual([
      {
        kind: "directory-unremoved",
        directory: "/x",
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
      },
      {
        kind: "directory-unremoved",
        directory: "/y",
        detail: { kind: "parser-text", parser: "node", text: "EPERM" },
      },
    ]);
  });
});
