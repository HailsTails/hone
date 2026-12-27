import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { type WriteSideInstallStage, writeSideInstalls } from "./write-side-installs.ts";

describe("writeSideInstalls", () => {
  it("installs the baseline, then the head, each from its own tarball with the one tree", () => {
    const head = createAbsoluteRoot("/work/head");
    assert(head.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const baselineTarball = createAbsoluteRoot("/work/b.tgz");
    assert(baselineTarball.outcome === "ok");
    const headTarball = createAbsoluteRoot("/work/h.tgz");
    assert(headTarball.outcome === "ok");
    const baseline = createAbsoluteRoot("/work/baseline");
    assert(baseline.outcome === "ok");
    const baselineEntry = createAbsoluteRoot("/work/baseline/hone.js");
    assert(baselineEntry.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const headInstall = {
      directory: head.value,
      command: headEntry.value,
      resolvedHone: "/work/head/node_modules/hone",
    };
    const tarballs = { baseline: baselineTarball.value, head: headTarball.value };
    const baselineInstall = {
      directory: baseline.value,
      command: baselineEntry.value,
      resolvedHone: "/work/baseline/node_modules/hone",
    };
    const writeSideInstall = vi
      .fn<WriteSideInstallStage>()
      .mockReturnValueOnce({
        directories: [baselineInstall.directory],
        install: { outcome: "ok", value: baselineInstall },
      })
      .mockReturnValueOnce({
        directories: [headInstall.directory],
        install: { outcome: "ok", value: headInstall },
      });

    const installs = writeSideInstalls({
      writeSideInstall,
      repo: repoRoot.value,
      tarballs,
      tree: "4b825dc6",
    });

    expect({ installs, installed: writeSideInstall.mock.calls }).toEqual({
      installs: {
        directories: ["/work/baseline", "/work/head"],
        installs: { outcome: "ok", value: { baseline: baselineInstall, head: headInstall } },
      },
      installed: [
        [{ repo: "/work/large-repo", side: "baseline", tarball: "/work/b.tgz", tree: "4b825dc6" }],
        [{ repo: "/work/large-repo", side: "head", tarball: "/work/h.tgz", tree: "4b825dc6" }],
      ],
    });
  });

  it("installs no head when the baseline cannot be installed, keeping the baseline's worktree to remove", () => {
    const baselineTarball = createAbsoluteRoot("/work/b.tgz");
    assert(baselineTarball.outcome === "ok");
    const headTarball = createAbsoluteRoot("/work/h.tgz");
    assert(headTarball.outcome === "ok");
    const baseline = createAbsoluteRoot("/work/baseline");
    assert(baseline.outcome === "ok");
    const baselineEntry = createAbsoluteRoot("/work/baseline/hone.js");
    assert(baselineEntry.outcome === "ok");
    const repoRoot = createAbsoluteRoot("/work/large-repo");
    assert(repoRoot.outcome === "ok");
    const tarballs = { baseline: baselineTarball.value, head: headTarball.value };
    const baselineInstall = {
      directory: baseline.value,
      command: baselineEntry.value,
      resolvedHone: "/work/baseline/node_modules/hone",
    };
    const writeSideInstall = vi.fn<WriteSideInstallStage>().mockReturnValue({
      directories: [baselineInstall.directory],
      install: {
        outcome: "failed",
        error: { side: "baseline", failure: { kind: "lockfile-missing" } },
      },
    });

    const installs = writeSideInstalls({
      writeSideInstall,
      repo: repoRoot.value,
      tarballs,
      tree: "4b825dc6",
    });

    expect({ installs, sides: writeSideInstall.mock.calls.length }).toEqual({
      installs: {
        directories: ["/work/baseline"],
        installs: {
          outcome: "failed",
          error: { side: "baseline", failure: { kind: "lockfile-missing" } },
        },
      },
      sides: 1,
    });
  });
});
