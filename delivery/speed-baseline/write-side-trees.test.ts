import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { type WriteSideTreeStage, writeSideTrees } from "./write-side-trees.ts";

const SAMPLE_SETTINGS = "delivery/speed-baseline/oxlint-sample-settings.json";

describe("writeSideTrees", () => {
  it("writes the baseline's tree, then the head's, both with the head's sample settings", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const baselineInstallRoot = createAbsoluteRoot("/bi");
    assert(baselineInstallRoot.outcome === "ok");
    const baselineEntry = createAbsoluteRoot("/bi/hone.js");
    assert(baselineEntry.outcome === "ok");
    const headInstallRoot = createAbsoluteRoot("/hi");
    assert(headInstallRoot.outcome === "ok");
    const headEntry = createAbsoluteRoot("/hi/hone.js");
    assert(headEntry.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");
    const baselineInstall = {
      directory: baselineInstallRoot.value,
      command: baselineEntry.value,
      resolvedHone: "/b",
    };
    const headInstall = {
      directory: headInstallRoot.value,
      command: headEntry.value,
      resolvedHone: "/h",
    };
    const writeSideTree = vi
      .fn<WriteSideTreeStage>()
      .mockReturnValueOnce({ tree: { outcome: "ok", value: "5d1e0a2c" }, leftovers: [] })
      .mockReturnValueOnce({ tree: { outcome: "ok", value: "9a7f3b10" }, leftovers: [] });

    const trees = writeSideTrees({
      writeSideTree,
      installs: { baseline: baselineInstall, head: headInstall },
      settingsRoot: honeRoot.value,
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
            settingsRoot: "/work/hone",
            sample,
          },
        ],
        [
          {
            install: headInstall,
            settingsRoot: "/work/hone",
            sample,
          },
        ],
      ],
    });
  });

  it("names the baseline, and writes no head tree, when the baseline's Hone refuses the sample", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const installRoot = createAbsoluteRoot("/work/install");
    assert(installRoot.outcome === "ok");
    const installedEntry = createAbsoluteRoot("/work/install/hone.js");
    assert(installedEntry.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");

    const install = {
      directory: installRoot.value,
      command: installedEntry.value,
      resolvedHone: "/work/install/node_modules/hone",
    };
    const writeSideTree = vi.fn<WriteSideTreeStage>().mockReturnValue({
      tree: {
        outcome: "failed",
        error: {
          kind: "hone-command-failed",
          subcommand: "project",
          command: { kind: "exited", status: 2, output: "unknown key" },
        },
      },
      leftovers: [],
    });

    const trees = writeSideTrees({
      writeSideTree,
      installs: { baseline: install, head: install },
      settingsRoot: honeRoot.value,
      sample,
    });

    expect({ trees, calls: writeSideTree.mock.calls.length }).toEqual({
      trees: {
        trees: {
          outcome: "failed",
          error: {
            side: "baseline",
            failure: {
              kind: "hone-command-failed",
              subcommand: "project",
              command: { kind: "exited", status: 2, output: "unknown key" },
            },
          },
        },
        leftovers: [],
      },
      calls: 1,
    });
  });

  it("names the head, with both sides' leftovers, when the head's tree cannot be written", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const installRoot = createAbsoluteRoot("/i");
    assert(installRoot.outcome === "ok");
    const installedEntry = createAbsoluteRoot("/i/hone.js");
    assert(installedEntry.outcome === "ok");
    const baselineIndexFolder = createAbsoluteRoot("/x");
    assert(baselineIndexFolder.outcome === "ok");
    const headIndexFolder = createAbsoluteRoot("/y");
    assert(headIndexFolder.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/h");
    assert(honeRoot.outcome === "ok");
    const install = {
      directory: installRoot.value,
      command: installedEntry.value,
      resolvedHone: "/i/hone",
    };
    const writeSideTree = vi
      .fn<WriteSideTreeStage>()
      .mockReturnValueOnce({
        tree: { outcome: "ok", value: "5d1e0a2c" },
        leftovers: [
          { kind: "directory-unremoved", directory: baselineIndexFolder.value, detail: "EBUSY" },
        ],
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
        leftovers: [
          { kind: "directory-unremoved", directory: headIndexFolder.value, detail: "EPERM" },
        ],
      });

    const trees = writeSideTrees({
      writeSideTree,
      installs: { baseline: install, head: install },
      settingsRoot: honeRoot.value,
      sample,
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
        { kind: "directory-unremoved", directory: "/x", detail: "EBUSY" },
        { kind: "directory-unremoved", directory: "/y", detail: "EPERM" },
      ],
    });
  });
});
