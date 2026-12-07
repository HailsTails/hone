import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { type WriteSideInstallStage, writeSideInstalls } from "./write-side-installs.ts";

describe("writeSideInstalls", () => {
  it("installs the baseline, then the head, each from its own tarball with the one tree", () => {
    const roots = everyOk({
      entries: [
        "/work/head",
        "/work/head/hone.js",
        "/work/b.tgz",
        "/work/h.tgz",
        "/work/baseline",
        "/work/baseline/hone.js",
        "/work/large-repo",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [head, headEntry, baselineTarball, headTarball, baseline, baselineEntry, repoRoot] =
      roots.value;
    const headInstall = {
      directory: head,
      command: headEntry,
      resolvedHone: "/work/head/node_modules/hone",
    };
    const tarballs = {
      baseline: baselineTarball,
      head: headTarball,
    };
    const baselineInstall = {
      directory: baseline,
      command: baselineEntry,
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
      repo: repoRoot,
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
    const roots = everyOk({
      entries: [
        "/work/b.tgz",
        "/work/h.tgz",
        "/work/baseline",
        "/work/baseline/hone.js",
        "/work/large-repo",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baselineTarball, headTarball, baseline, baselineEntry, repoRoot] = roots.value;
    const tarballs = {
      baseline: baselineTarball,
      head: headTarball,
    };
    const baselineInstall = {
      directory: baseline,
      command: baselineEntry,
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
      repo: repoRoot,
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
