import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { type WriteSpeedSidesStages, writeSpeedSides } from "./write-speed-sides.ts";

const SAMPLE_SETTINGS = "delivery/speed-baseline/oxlint-sample-settings.json";

describe("writeSpeedSides", () => {
  it("hands each side's tarball and the target tree to the installs", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/work/b.tgz", "/work/h.tgz", "/work/hone", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baselineTarball, headTarball, honeRoot, targetRoot] = roots.value;

    const packed = {
      baseline: baselineTarball,
      head: headTarball,
    };
    const writeSideInstalls = vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>().mockReturnValue({
      directories: [],
      installs: {
        outcome: "failed",
        error: { side: "head", failure: { kind: "lockfile-missing" } },
      },
    });

    writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi
          .fn<WriteSpeedSidesStages["writeTarballs"]>()
          .mockReturnValue({ checkouts: [], tarballs: { outcome: "ok", value: packed } }),
        writeSideInstalls,
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>(),
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]),
      },
      repo: targetRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot,
    });

    expect(writeSideInstalls.mock.calls).toEqual([
      [
        {
          repo: "/work/large-repo",
          tarballs: { baseline: "/work/b.tgz", head: "/work/h.tgz" },
          tree: "4b825dc6",
        },
      ],
    ]);
  });

  it("hands back the installs, each side's tree and what it made, with the trees' leftovers", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/x", "/b", "/b.tgz", "/h.tgz", "/h", "/y", "/t"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, entry, targetIndex, baseline, baselineTgz, headTgz, hone, sideIndex, repo] =
      roots.value;
    const install = { directory: installRoot, command: entry, resolvedHone: "/i/hone" };

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi.fn<WriteSpeedSidesStages["readTargetTree"]>().mockReturnValue({
          tree: { outcome: "ok", value: "4b825dc6" },
          leftovers: [{ kind: "directory-unremoved", directory: targetIndex, detail: "EPERM" }],
        }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baseline],
          tarballs: { outcome: "ok", value: { baseline: baselineTgz, head: headTgz } },
        }),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>().mockReturnValue({
          directories: [install.directory],
          installs: { outcome: "ok", value: { baseline: install, head: install } },
        }),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>().mockReturnValue({
          trees: { outcome: "ok", value: { baseline: "5d1e0a2c", head: "9a7f3b10" } },
          leftovers: [{ kind: "directory-unremoved", directory: sideIndex, detail: "EBUSY" }],
        }),
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>(),
      },
      repo,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: hone,
    });

    expect(sides).toEqual({
      written: {
        outcome: "ok",
        value: {
          installs: { baseline: install, head: install },
          trees: { baseline: "5d1e0a2c", head: "9a7f3b10" },
          made: { installs: ["/i"], checkouts: ["/b"] },
        },
      },
      leftovers: [
        { kind: "directory-unremoved", directory: "/x", detail: "EPERM" },
        { kind: "directory-unremoved", directory: "/y", detail: "EBUSY" },
      ],
    });
  });

  it("hands each side's install, the head's root for the sample settings and the target base to the trees", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/work/install", "/work/install/hone.js", "/work/baseline", "/b.tgz"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, baselineRoot, baselineTarball] = roots.value;
    const moreRoots = everyOk({
      entries: ["/h.tgz", "/work/hone", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(moreRoots.outcome === "ok");
    const [headTarball, honeRoot, targetRoot] = moreRoots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };
    const writeSideTrees = vi.fn<WriteSpeedSidesStages["writeSideTrees"]>().mockReturnValue({
      trees: { outcome: "ok", value: { baseline: "5d1e0a2c", head: "9a7f3b10" } },
      leftovers: [],
    });

    writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baselineRoot],
          tarballs: {
            outcome: "ok",
            value: {
              baseline: baselineTarball,
              head: headTarball,
            },
          },
        }),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>().mockReturnValue({
          directories: [install.directory],
          installs: { outcome: "ok", value: { baseline: install, head: install } },
        }),
        writeSideTrees,
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>(),
      },
      repo: targetRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot,
    });

    expect(writeSideTrees.mock.calls).toEqual([
      [
        {
          installs: { baseline: install, head: install },
          settingsRoot: "/work/hone",
          sample,
        },
      ],
    ]);
  });

  it("removes the installs and checkouts it made when a side's records cannot be written", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/b", "/b.tgz", "/h.tgz", "/h", "/x", "/t"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, entry, baseline, baselineTgz, headTgz, hone, sideIndex, repo] = roots.value;
    const install = { directory: installRoot, command: entry, resolvedHone: "/i/hone" };
    const cleanUp = vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]);

    writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baseline],
          tarballs: {
            outcome: "ok",
            value: {
              baseline: baselineTgz,
              head: headTgz,
            },
          },
        }),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>().mockReturnValue({
          directories: [install.directory],
          installs: { outcome: "ok", value: { baseline: install, head: install } },
        }),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>().mockReturnValue({
          trees: {
            outcome: "failed",
            error: {
              side: "head",
              failure: {
                kind: "hone-command-failed",
                subcommand: "record-debt",
                command: { kind: "exited", status: 2, output: "refused" },
              },
            },
          },
          leftovers: [{ kind: "directory-unremoved", directory: sideIndex, detail: "EPERM" }],
        }),
        cleanUp,
      },
      repo,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: hone,
    });

    expect(cleanUp.mock.calls).toEqual([[{ repo: "/t", installs: ["/i"], checkouts: ["/b"] }]]);
  });

  it("hands back the side's refusal, with the trees' leftovers before the clean-up's", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/b", "/b.tgz", "/h.tgz", "/h", "/x", "/t"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, entry, baseline, baselineTgz, headTgz, hone, sideIndex, target] =
      roots.value;
    const install = {
      directory: installRoot,
      command: entry,
      resolvedHone: "/i/node_modules/hone",
    };
    const cleanUp = vi
      .fn<WriteSpeedSidesStages["cleanUp"]>()
      .mockReturnValue([{ kind: "directory-unremoved", directory: installRoot, detail: "EBUSY" }]);

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baseline],
          tarballs: { outcome: "ok", value: { baseline: baselineTgz, head: headTgz } },
        }),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>().mockReturnValue({
          directories: [install.directory],
          installs: { outcome: "ok", value: { baseline: install, head: install } },
        }),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>().mockReturnValue({
          trees: {
            outcome: "failed",
            error: { side: "head", failure: { kind: "lockfile-missing" } },
          },
          leftovers: [{ kind: "directory-unremoved", directory: sideIndex, detail: "EPERM" }],
        }),
        cleanUp,
      },
      repo: target,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: hone,
    });

    expect(sides).toEqual({
      written: {
        outcome: "failed",
        error: { side: "head", failure: { kind: "lockfile-missing" } },
      },
      leftovers: [
        { kind: "directory-unremoved", directory: "/x", detail: "EPERM" },
        { kind: "directory-unremoved", directory: "/i", detail: "EBUSY" },
      ],
    });
  });

  it("removes what the installs made, and hands back the refusal, when a side cannot be installed", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/b", "/b.tgz", "/h.tgz", "/h", "/i/baseline", "/t"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baselineRoot, baselineTarball, headTarball, honeRoot, baselineInstall, targetRoot] =
      roots.value;

    const cleanUp = vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]);

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baselineRoot],
          tarballs: {
            outcome: "ok",
            value: {
              baseline: baselineTarball,
              head: headTarball,
            },
          },
        }),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>().mockReturnValue({
          directories: [baselineInstall],
          installs: {
            outcome: "failed",
            error: { side: "baseline", failure: { kind: "lockfile-missing" } },
          },
        }),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>(),
        cleanUp,
      },
      repo: targetRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot,
    });

    expect({ sides, removed: cleanUp.mock.calls }).toEqual({
      sides: {
        written: {
          outcome: "failed",
          error: { side: "baseline", failure: { kind: "lockfile-missing" } },
        },
        leftovers: [],
      },
      removed: [[{ repo: "/t", installs: ["/i/baseline"], checkouts: ["/b"] }]],
    });
  });

  it("packs the pinned baseline revision in the mode it is asked for", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, honeRoot] = roots.value;

    const writeTarballs = vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
      checkouts: [],
      tarballs: {
        outcome: "failed",
        error: { side: "baseline", failure: { kind: "tarball-unnamed", output: "" } },
      },
    });

    writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs,
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>(),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>(),
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]),
      },
      repo: targetRoot,
      mode: "calibrate",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot,
    });

    expect(writeTarballs.mock.calls).toEqual([
      [{ revision: "v2.0.0-pre.4", headRoot: "/work/hone", mode: "calibrate" }],
    ]);
  });

  it("removes the checkout, and installs nothing, when a tarball cannot be packed", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/work/baseline", "/work/large-repo", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baselineRoot, targetRoot, honeRoot] = roots.value;

    const cleanUp = vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]);
    const writeSideInstalls = vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>();

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baselineRoot],
          tarballs: {
            outcome: "failed",
            error: { side: "head", failure: { kind: "tarball-unnamed", output: "" } },
          },
        }),
        writeSideInstalls,
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>(),
        cleanUp,
      },
      repo: targetRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot,
    });

    expect({
      sides,
      removed: cleanUp.mock.calls,
      installed: writeSideInstalls.mock.calls,
    }).toEqual({
      sides: {
        written: {
          outcome: "failed",
          error: { side: "head", failure: { kind: "tarball-unnamed", output: "" } },
        },
        leftovers: [],
      },
      removed: [[{ repo: "/work/large-repo", installs: [], checkouts: ["/work/baseline"] }]],
      installed: [],
    });
  });

  it("reads the target's tree without the adoption files", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/work/index", "/work/large-repo", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [indexFile, targetRoot, honeRoot] = roots.value;

    const readTargetTree = vi.fn<WriteSpeedSidesStages["readTargetTree"]>().mockReturnValue({
      tree: {
        outcome: "failed",
        error: { kind: "target-index-directory-uncreatable", detail: "unavailable" },
      },
      leftovers: [{ kind: "directory-unremoved", directory: indexFile, detail: "EPERM" }],
    });

    writeSpeedSides({
      stages: {
        readTargetTree,
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>(),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>(),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>(),
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>(),
      },
      repo: targetRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot,
    });

    expect(readTargetTree.mock.calls).toEqual([
      [
        {
          repo: "/work/large-repo",
          excluded: [
            "hone-records",
            ":(glob)**/hone.config.json",
            ":(glob)**/hone.oxlint.json",
            ":(glob)**/hone.eslint.mjs",
            ":(glob)**/hone.eslint.d.mts",
            ":(glob)**/hone.eslint.checks.mjs",
            ":(glob)**/hone.eslint.checks.d.mts",
            ":(glob)**/hone.eslint.ts",
            ":(glob)**/hone.eslint.checks.ts",
          ],
        },
      ],
    ]);
  });

  it("packs nothing when the target's tree cannot be read, handing back the target's failure and what the tree left", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const roots = everyOk({
      entries: ["/work/index", "/work/large-repo", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [indexFile, targetRoot, honeRoot] = roots.value;

    const writeTarballs = vi.fn<WriteSpeedSidesStages["writeTarballs"]>();
    const readTargetTree = vi.fn<WriteSpeedSidesStages["readTargetTree"]>().mockReturnValue({
      tree: {
        outcome: "failed",
        error: { kind: "target-index-directory-uncreatable", detail: "unavailable" },
      },
      leftovers: [{ kind: "directory-unremoved", directory: indexFile, detail: "EPERM" }],
    });

    const sides = writeSpeedSides({
      stages: {
        readTargetTree,
        writeTarballs,
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>(),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>(),
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>(),
      },
      repo: targetRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot,
    });

    expect({ sides, packed: writeTarballs.mock.calls }).toEqual({
      sides: {
        written: {
          outcome: "failed",
          error: {
            side: "target",
            failure: { kind: "target-index-directory-uncreatable", detail: "unavailable" },
          },
        },
        leftovers: [{ kind: "directory-unremoved", directory: "/work/index", detail: "EPERM" }],
      },
      packed: [],
    });
  });
});
