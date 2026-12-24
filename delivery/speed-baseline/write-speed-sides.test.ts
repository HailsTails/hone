import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { type WriteSpeedSidesStages, writeSpeedSides } from "./write-speed-sides.ts";

const SAMPLE_SETTINGS = "delivery/speed-baseline/oxlint-sample-settings.json";

describe("writeSpeedSides", () => {
  it("hands each side's tarball and the target tree to the installs", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const baselineTarball = createAbsoluteRoot("/work/b.tgz");
    assert(baselineTarball.outcome === "ok");
    const headTarball = createAbsoluteRoot("/work/h.tgz");
    assert(headTarball.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");

    const packed = {
      baseline: baselineTarball.value,
      head: headTarball.value,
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
      repo: targetRoot.value,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot.value,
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
    const installRoot = createAbsoluteRoot("/i");
    assert(installRoot.outcome === "ok");
    const entry = createAbsoluteRoot("/i/hone.js");
    assert(entry.outcome === "ok");
    const targetIndex = createAbsoluteRoot("/x");
    assert(targetIndex.outcome === "ok");
    const baseline = createAbsoluteRoot("/b");
    assert(baseline.outcome === "ok");
    const baselineTgz = createAbsoluteRoot("/b.tgz");
    assert(baselineTgz.outcome === "ok");
    const headTgz = createAbsoluteRoot("/h.tgz");
    assert(headTgz.outcome === "ok");
    const hone = createAbsoluteRoot("/h");
    assert(hone.outcome === "ok");
    const sideIndex = createAbsoluteRoot("/y");
    assert(sideIndex.outcome === "ok");
    const repo = createAbsoluteRoot("/t");
    assert(repo.outcome === "ok");
    const install = { directory: installRoot.value, command: entry.value, resolvedHone: "/i/hone" };

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi.fn<WriteSpeedSidesStages["readTargetTree"]>().mockReturnValue({
          tree: { outcome: "ok", value: "4b825dc6" },
          leftovers: [
            { kind: "directory-unremoved", directory: targetIndex.value, detail: "EPERM" },
          ],
        }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baseline.value],
          tarballs: { outcome: "ok", value: { baseline: baselineTgz.value, head: headTgz.value } },
        }),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>().mockReturnValue({
          directories: [install.directory],
          installs: { outcome: "ok", value: { baseline: install, head: install } },
        }),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>().mockReturnValue({
          trees: { outcome: "ok", value: { baseline: "5d1e0a2c", head: "9a7f3b10" } },
          leftovers: [{ kind: "directory-unremoved", directory: sideIndex.value, detail: "EBUSY" }],
        }),
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>(),
      },
      repo: repo.value,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: hone.value,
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
    const installRoot = createAbsoluteRoot("/work/install");
    assert(installRoot.outcome === "ok");
    const installedEntry = createAbsoluteRoot("/work/install/hone.js");
    assert(installedEntry.outcome === "ok");
    const baselineRoot = createAbsoluteRoot("/work/baseline");
    assert(baselineRoot.outcome === "ok");
    const baselineTarball = createAbsoluteRoot("/b.tgz");
    assert(baselineTarball.outcome === "ok");
    const headTarball = createAbsoluteRoot("/h.tgz");
    assert(headTarball.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");
    const install = {
      directory: installRoot.value,
      command: installedEntry.value,
      resolvedHone: "/i/hone",
    };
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
          checkouts: [baselineRoot.value],
          tarballs: {
            outcome: "ok",
            value: {
              baseline: baselineTarball.value,
              head: headTarball.value,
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
      repo: targetRoot.value,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot.value,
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
    const installRoot = createAbsoluteRoot("/i");
    assert(installRoot.outcome === "ok");
    const entry = createAbsoluteRoot("/i/hone.js");
    assert(entry.outcome === "ok");
    const baseline = createAbsoluteRoot("/b");
    assert(baseline.outcome === "ok");
    const baselineTgz = createAbsoluteRoot("/b.tgz");
    assert(baselineTgz.outcome === "ok");
    const headTgz = createAbsoluteRoot("/h.tgz");
    assert(headTgz.outcome === "ok");
    const hone = createAbsoluteRoot("/h");
    assert(hone.outcome === "ok");
    const sideIndex = createAbsoluteRoot("/x");
    assert(sideIndex.outcome === "ok");
    const repo = createAbsoluteRoot("/t");
    assert(repo.outcome === "ok");
    const install = { directory: installRoot.value, command: entry.value, resolvedHone: "/i/hone" };
    const cleanUp = vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]);

    writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baseline.value],
          tarballs: {
            outcome: "ok",
            value: {
              baseline: baselineTgz.value,
              head: headTgz.value,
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
          leftovers: [{ kind: "directory-unremoved", directory: sideIndex.value, detail: "EPERM" }],
        }),
        cleanUp,
      },
      repo: repo.value,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: hone.value,
    });

    expect(cleanUp.mock.calls).toEqual([[{ repo: "/t", installs: ["/i"], checkouts: ["/b"] }]]);
  });

  it("hands back the side's refusal, with the trees' leftovers before the clean-up's", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const installRoot = createAbsoluteRoot("/i");
    assert(installRoot.outcome === "ok");
    const entry = createAbsoluteRoot("/i/hone.js");
    assert(entry.outcome === "ok");
    const baseline = createAbsoluteRoot("/b");
    assert(baseline.outcome === "ok");
    const baselineTgz = createAbsoluteRoot("/b.tgz");
    assert(baselineTgz.outcome === "ok");
    const headTgz = createAbsoluteRoot("/h.tgz");
    assert(headTgz.outcome === "ok");
    const hone = createAbsoluteRoot("/h");
    assert(hone.outcome === "ok");
    const sideIndex = createAbsoluteRoot("/x");
    assert(sideIndex.outcome === "ok");
    const target = createAbsoluteRoot("/t");
    assert(target.outcome === "ok");
    const install = {
      directory: installRoot.value,
      command: entry.value,
      resolvedHone: "/i/node_modules/hone",
    };
    const cleanUp = vi
      .fn<WriteSpeedSidesStages["cleanUp"]>()
      .mockReturnValue([
        { kind: "directory-unremoved", directory: installRoot.value, detail: "EBUSY" },
      ]);

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baseline.value],
          tarballs: { outcome: "ok", value: { baseline: baselineTgz.value, head: headTgz.value } },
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
          leftovers: [{ kind: "directory-unremoved", directory: sideIndex.value, detail: "EPERM" }],
        }),
        cleanUp,
      },
      repo: target.value,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: hone.value,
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
    const baselineRoot = createAbsoluteRoot("/b");
    assert(baselineRoot.outcome === "ok");
    const baselineTarball = createAbsoluteRoot("/b.tgz");
    assert(baselineTarball.outcome === "ok");
    const headTarball = createAbsoluteRoot("/h.tgz");
    assert(headTarball.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/h");
    assert(honeRoot.outcome === "ok");
    const baselineInstall = createAbsoluteRoot("/i/baseline");
    assert(baselineInstall.outcome === "ok");
    const targetRoot = createAbsoluteRoot("/t");
    assert(targetRoot.outcome === "ok");

    const cleanUp = vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]);

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baselineRoot.value],
          tarballs: {
            outcome: "ok",
            value: {
              baseline: baselineTarball.value,
              head: headTarball.value,
            },
          },
        }),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>().mockReturnValue({
          directories: [baselineInstall.value],
          installs: {
            outcome: "failed",
            error: { side: "baseline", failure: { kind: "lockfile-missing" } },
          },
        }),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>(),
        cleanUp,
      },
      repo: targetRoot.value,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot.value,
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
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");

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
      repo: targetRoot.value,
      mode: "calibrate",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot.value,
    });

    expect(writeTarballs.mock.calls).toEqual([
      [{ revision: "v2.0.0-pre.4", headRoot: "/work/hone", mode: "calibrate" }],
    ]);
  });

  it("removes the checkout, and installs nothing, when a tarball cannot be packed", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const sample = { baseRevision: "a4af1c897", settings: settings.value };
    const baselineRoot = createAbsoluteRoot("/work/baseline");
    assert(baselineRoot.outcome === "ok");
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");

    const cleanUp = vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]);
    const writeSideInstalls = vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>();

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baselineRoot.value],
          tarballs: {
            outcome: "failed",
            error: { side: "head", failure: { kind: "tarball-unnamed", output: "" } },
          },
        }),
        writeSideInstalls,
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>(),
        cleanUp,
      },
      repo: targetRoot.value,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot.value,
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
    const indexFile = createAbsoluteRoot("/work/index");
    assert(indexFile.outcome === "ok");
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");

    const readTargetTree = vi.fn<WriteSpeedSidesStages["readTargetTree"]>().mockReturnValue({
      tree: {
        outcome: "failed",
        error: { kind: "target-index-directory-uncreatable", detail: "unavailable" },
      },
      leftovers: [{ kind: "directory-unremoved", directory: indexFile.value, detail: "EPERM" }],
    });

    writeSpeedSides({
      stages: {
        readTargetTree,
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>(),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>(),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>(),
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>(),
      },
      repo: targetRoot.value,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot.value,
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
    const indexFile = createAbsoluteRoot("/work/index");
    assert(indexFile.outcome === "ok");
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");
    const honeRoot = createAbsoluteRoot("/work/hone");
    assert(honeRoot.outcome === "ok");

    const writeTarballs = vi.fn<WriteSpeedSidesStages["writeTarballs"]>();
    const readTargetTree = vi.fn<WriteSpeedSidesStages["readTargetTree"]>().mockReturnValue({
      tree: {
        outcome: "failed",
        error: { kind: "target-index-directory-uncreatable", detail: "unavailable" },
      },
      leftovers: [{ kind: "directory-unremoved", directory: indexFile.value, detail: "EPERM" }],
    });

    const sides = writeSpeedSides({
      stages: {
        readTargetTree,
        writeTarballs,
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>(),
        writeSideTrees: vi.fn<WriteSpeedSidesStages["writeSideTrees"]>(),
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>(),
      },
      repo: targetRoot.value,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      sample,
      headRoot: honeRoot.value,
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
