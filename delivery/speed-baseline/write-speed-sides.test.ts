import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { type WriteSpeedSidesStages, writeSpeedSides } from "./write-speed-sides.ts";

const INSTALL_PATHS = ["/work/install", "/work/install/hone.js"] as const;

const TARBALL_PATHS = ["/b.tgz", "/h.tgz"] as const;

describe("writeSpeedSides", () => {
  it("hands the tarballs and the target tree to the installs", () => {
    const roots = everyOk({
      entries: ["/work/b.tgz", "/work/h.tgz", "/work/large-repo", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baselineTarball, headTarball, repoRoot, honeRoot] = roots.value;
    const tarballs = {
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
          .mockReturnValue({ checkouts: [], tarballs: { outcome: "ok", value: tarballs } }),
        writeSideInstalls,
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]),
      },
      repo: repoRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      headRoot: honeRoot,
    });

    expect(writeSideInstalls.mock.calls).toEqual([
      [{ repo: "/work/large-repo", tarballs, tree: "4b825dc6" }],
    ]);
  });

  it("hands back the installs, the tree and what it made, with the tree's leftovers", () => {
    const installPaths = everyOk({ entries: INSTALL_PATHS, resolve: createAbsoluteRoot });
    assert(installPaths.outcome === "ok");
    const [installRoot, installEntry] = installPaths.value;
    const tarballPaths = everyOk({ entries: TARBALL_PATHS, resolve: createAbsoluteRoot });
    assert(tarballPaths.outcome === "ok");
    const [baselineTarball, headTarball] = tarballPaths.value;
    const roots = everyOk({
      entries: ["/work/index", "/work/baseline", "/work/large-repo", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [index, baseline, repoRoot, honeRoot] = roots.value;
    const install = {
      directory: installRoot,
      command: installEntry,
      resolvedHone: "/work/install/node_modules/hone",
    };

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi.fn<WriteSpeedSidesStages["readTargetTree"]>().mockReturnValue({
          tree: { outcome: "ok", value: "4b825dc6" },
          leftovers: [
            {
              kind: "directory-unremoved",
              directory: index,
              detail: "EPERM",
            },
          ],
        }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baseline],
          tarballs: {
            outcome: "ok",
            value: { baseline: baselineTarball, head: headTarball },
          },
        }),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>().mockReturnValue({
          directories: [install.directory],
          installs: { outcome: "ok", value: { baseline: install, head: install } },
        }),
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>(),
      },
      repo: repoRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      headRoot: honeRoot,
    });

    expect(sides).toEqual({
      written: {
        outcome: "ok",
        value: {
          installs: { baseline: install, head: install },
          tree: "4b825dc6",
          made: { installs: ["/work/install"], checkouts: ["/work/baseline"] },
        },
      },
      leftovers: [{ kind: "directory-unremoved", directory: "/work/index", detail: "EPERM" }],
    });
  });

  it("removes what the installs made, and hands back the refusal, when a side cannot be installed", () => {
    const roots = everyOk({
      entries: [
        "/work/baseline",
        "/b.tgz",
        "/h.tgz",
        "/work/install/baseline",
        "/work/large-repo",
        "/work/hone",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, baselineTarball, headTarball, installedBaseline, repoRoot, honeRoot] =
      roots.value;
    const cleanUp = vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]);

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baseline],
          tarballs: {
            outcome: "ok",
            value: { baseline: baselineTarball, head: headTarball },
          },
        }),
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>().mockReturnValue({
          directories: [installedBaseline],
          installs: {
            outcome: "failed",
            error: { side: "baseline", failure: { kind: "lockfile-missing" } },
          },
        }),
        cleanUp,
      },
      repo: repoRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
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
      removed: [
        [
          {
            repo: "/work/large-repo",
            installs: ["/work/install/baseline"],
            checkouts: ["/work/baseline"],
          },
        ],
      ],
    });
  });

  it("packs the pinned baseline revision in the mode it is asked for", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, honeRoot] = roots.value;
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
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]),
      },
      repo: repoRoot,
      mode: "calibrate",
      revision: "v2.0.0-pre.4",
      headRoot: honeRoot,
    });

    expect(writeTarballs.mock.calls).toEqual([
      [{ revision: "v2.0.0-pre.4", headRoot: "/work/hone", mode: "calibrate" }],
    ]);
  });

  it("removes the checkout, and installs nothing, when a tarball cannot be packed", () => {
    const roots = everyOk({
      entries: ["/work/baseline", "/work/large-repo", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, repoRoot, honeRoot] = roots.value;
    const cleanUp = vi.fn<WriteSpeedSidesStages["cleanUp"]>().mockReturnValue([]);
    const writeSideInstalls = vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>();

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi
          .fn<WriteSpeedSidesStages["readTargetTree"]>()
          .mockReturnValue({ tree: { outcome: "ok", value: "4b825dc6" }, leftovers: [] }),
        writeTarballs: vi.fn<WriteSpeedSidesStages["writeTarballs"]>().mockReturnValue({
          checkouts: [baseline],
          tarballs: {
            outcome: "failed",
            error: { side: "head", failure: { kind: "tarball-unnamed", output: "" } },
          },
        }),
        writeSideInstalls,
        cleanUp,
      },
      repo: repoRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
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

  it("packs nothing when the target's tree cannot be read, and hands back what the tree left", () => {
    const roots = everyOk({
      entries: ["/work/index", "/work/large-repo", "/work/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [index, repoRoot, honeRoot] = roots.value;
    const writeTarballs = vi.fn<WriteSpeedSidesStages["writeTarballs"]>();

    const sides = writeSpeedSides({
      stages: {
        readTargetTree: vi.fn<WriteSpeedSidesStages["readTargetTree"]>().mockReturnValue({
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
          leftovers: [
            {
              kind: "directory-unremoved",
              directory: index,
              detail: "EPERM",
            },
          ],
        }),
        writeTarballs,
        writeSideInstalls: vi.fn<WriteSpeedSidesStages["writeSideInstalls"]>(),
        cleanUp: vi.fn<WriteSpeedSidesStages["cleanUp"]>(),
      },
      repo: repoRoot,
      mode: "compare",
      revision: "v2.0.0-pre.4",
      headRoot: honeRoot,
    });

    expect({ sides, packed: writeTarballs.mock.calls }).toEqual({
      sides: {
        written: {
          outcome: "failed",
          error: {
            side: "target",
            failure: {
              kind: "target-index-directory-uncreatable",
              detail: "temporary root unavailable",
            },
          },
        },
        leftovers: [{ kind: "directory-unremoved", directory: "/work/index", detail: "EPERM" }],
      },
      packed: [],
    });
  });
});
