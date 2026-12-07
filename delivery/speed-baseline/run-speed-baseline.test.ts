import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createCommandLineArgumentsPort } from "./command-line-adapter.ts";
import { runSpeedBaseline, type SpeedBaselinePhases } from "./run-speed-baseline.ts";
import type { SpeedBaselineArgumentsPort } from "./speed-baseline-arguments-port.ts";

const INSTALL_PATHS = ["/work/install", "/work/install/hone.js"] as const;

const CONFIGURATION = {
  baselineRevision: "v2.0.0-pre.4",
  allowancePercents: { coldCpu: 5, coldWall: 5, warmCpu: 5, warmWall: 5 },
  pairCount: 5,
};

describe("runSpeedBaseline", () => {
  it("hands the supplied target base to measure and the pinned Hone revision to prepare", () => {
    const roots = everyOk({ entries: INSTALL_PATHS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [installRoot, installEntry] = roots.value;
    const install = {
      directory: installRoot,
      command: installEntry,
      resolvedHone: "/work/install/node_modules/hone",
    };
    const installs = { baseline: install, head: install };
    const prepare = vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
      written: {
        outcome: "ok",
        value: { installs, tree: "4b825dc6", made: { installs: [], checkouts: [] } },
      },
      leftovers: [],
    });
    const measure = vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
      run: { kind: "unprepared", refusal: { side: "head", failure: { kind: "lockfile-missing" } } },
      setUpMilliseconds: [],
      leftovers: [],
    });

    runSpeedBaseline({
      ports: {
        arguments: createCommandLineArgumentsPort({
          arguments: ["--repo", "large-repo", "--base-revision", "origin/main"],
          path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        }),
      },
      phases: {
        prepare,
        measure,
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]),
      },
      configuration: CONFIGURATION,
    });

    expect(prepare.mock.calls).toEqual([
      [{ repo: "/work/large-repo", mode: "compare", revision: "v2.0.0-pre.4" }],
    ]);
    expect(measure.mock.calls).toEqual([
      [
        {
          repo: "/work/large-repo",
          installs,
          tree: "4b825dc6",
          baseRevision: "origin/main",
          pairCount: 5,
        },
      ],
    ]);
  });

  it("hands clean-up what was prepared once the pairs end", () => {
    const roots = everyOk({
      entries: [
        "/work/install",
        "/work/install/hone.js",
        "/work/large-repo",
        "/work/baseline",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installEntry, repoRoot, baseline] = roots.value;
    const install = {
      directory: installRoot,
      command: installEntry,
      resolvedHone: "/work/install/node_modules/hone",
    };
    const cleanUp = vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]);

    runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: { repo: repoRoot, mode: "compare", targetBaseRevision: "HEAD" },
          }),
        },
      },
      phases: {
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: {
            outcome: "ok",
            value: {
              installs: { baseline: install, head: install },
              tree: "4b825dc6",
              made: { installs: [install.directory], checkouts: [baseline] },
            },
          },
          leftovers: [],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
          run: {
            kind: "unprepared",
            refusal: { side: "head", failure: { kind: "lockfile-missing" } },
          },
          setUpMilliseconds: [],
          leftovers: [],
        }),
        cleanUp,
      },
      configuration: CONFIGURATION,
    });

    expect(cleanUp.mock.calls).toEqual([
      [{ repo: "/work/large-repo", installs: ["/work/install"], checkouts: ["/work/baseline"] }],
    ]);
  });

  it("reports the preparation's, the pairs' and the clean-up's leftovers in that order", () => {
    const installPaths = everyOk({ entries: INSTALL_PATHS, resolve: createAbsoluteRoot });
    assert(installPaths.outcome === "ok");
    const [installRoot, installEntry] = installPaths.value;
    const roots = everyOk({
      entries: ["/work/large-repo", "/i", "/s", "/b"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, indexLeftover, sampleLeftover, baselineLeftover] = roots.value;
    const install = {
      directory: installRoot,
      command: installEntry,
      resolvedHone: "/work/install/node_modules/hone",
    };

    const outcome = runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: { repo: repoRoot, mode: "compare", targetBaseRevision: "HEAD" },
          }),
        },
      },
      phases: {
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: {
            outcome: "ok",
            value: {
              installs: { baseline: install, head: install },
              tree: "4b825dc6",
              made: { installs: [], checkouts: [] },
            },
          },
          leftovers: [{ kind: "directory-unremoved", directory: indexLeftover, detail: "EPERM" }],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
          run: {
            kind: "unprepared",
            refusal: { side: "head", failure: { kind: "lockfile-missing" } },
          },
          setUpMilliseconds: [],
          leftovers: [{ kind: "directory-unremoved", directory: sampleLeftover, detail: "EBUSY" }],
        }),
        cleanUp: vi
          .fn<SpeedBaselinePhases["cleanUp"]>()
          .mockReturnValue([
            { kind: "directory-unremoved", directory: baselineLeftover, detail: "EBUSY" },
          ]),
      },
      configuration: CONFIGURATION,
    });

    expect(outcome).toEqual({
      kind: "unprepared",
      refusal: { side: "head", failure: { kind: "lockfile-missing" } },
      leftovers: [
        { kind: "directory-unremoved", directory: "/i", detail: "EPERM" },
        { kind: "directory-unremoved", directory: "/s", detail: "EBUSY" },
        { kind: "directory-unremoved", directory: "/b", detail: "EBUSY" },
      ],
    });
  });
  it("measures nothing and reports the preparation's refusal when the sides cannot be prepared", () => {
    const roots = everyOk({
      entries: ["/work/index", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [index, repoRoot] = roots.value;
    const measure = vi.fn<SpeedBaselinePhases["measure"]>();
    const prepare = vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
      written: {
        outcome: "failed",
        error: { side: "baseline", failure: { kind: "lockfile-missing" } },
      },
      leftovers: [{ kind: "directory-unremoved", directory: index, detail: "EPERM" }],
    });

    const outcome = runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              repo: repoRoot,
              mode: "calibrate",
              targetBaseRevision: "HEAD",
            },
          }),
        },
      },
      phases: { prepare, measure, cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>() },
      configuration: CONFIGURATION,
    });

    expect({ outcome, prepared: prepare.mock.calls, measured: measure.mock.calls }).toEqual({
      outcome: {
        kind: "unprepared",
        refusal: { side: "baseline", failure: { kind: "lockfile-missing" } },
        leftovers: [{ kind: "directory-unremoved", directory: "/work/index", detail: "EPERM" }],
      },
      prepared: [[{ repo: "/work/large-repo", mode: "calibrate", revision: "v2.0.0-pre.4" }]],
      measured: [],
    });
  });

  it("refuses a missing target base revision before preparation", () => {
    const prepare = vi.fn<SpeedBaselinePhases["prepare"]>();

    const outcome = runSpeedBaseline({
      ports: {
        arguments: createCommandLineArgumentsPort({
          arguments: ["--repo", "large-repo"],
          path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
        }),
      },
      phases: {
        prepare,
        measure: vi.fn<SpeedBaselinePhases["measure"]>(),
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>(),
      },
      configuration: CONFIGURATION,
    });

    expect({ outcome, prepared: prepare.mock.calls }).toEqual({
      outcome: {
        kind: "usage-refused",
        refusal: {
          kind: "usage-refused",
          detail: expect.any(String),
          usage: expect.stringContaining("--base-revision <revision>"),
        },
      },
      prepared: [],
    });
  });
});
