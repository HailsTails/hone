import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createCommandLineArgumentsPort } from "./command-line-adapter.ts";
import type { LaunchCounts } from "./count-oxlint-launches.ts";
import { runSpeedBaseline, type SpeedBaselinePhases } from "./run-speed-baseline.ts";
import type {
  SpeedBaselineArgumentsPort,
  SpeedMeasurement,
} from "./speed-baseline-arguments-port.ts";

const SAMPLE_SETTINGS = "delivery/speed-baseline/oxlint-sample-settings.json";

const COUNTED: LaunchCounts = {
  launches: { outcome: "ok", value: { baseline: 23, head: 21 } },
  leftovers: [],
};

const FIVE_PERCENT_ALLOWANCES: SpeedMeasurement = {
  mode: "compare",
  allowancePercents: { coldCpu: 5, coldWall: 5, warmCpu: 5, warmWall: 5 },
};

describe("runSpeedBaseline", () => {
  it("hands prepare the given baseline revision, the mode and the target base", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const prepare = vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
      written: {
        outcome: "failed",
        error: { side: "baseline", failure: { kind: "lockfile-missing" } },
      },
      leftovers: [],
    });

    runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              repo: targetRoot,
              targetBaseRevision: "origin/main",
              baselineRevision: "9f1c2e7",
              sampleSettings: settings.value,
              measurement: { mode: "calibrate" },
            },
          }),
        },
      },
      phases: {
        prepare,
        measure: vi.fn<SpeedBaselinePhases["measure"]>(),
        count: vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue(COUNTED),
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>(),
      },
      pairCount: 5,
    });

    expect(prepare.mock.calls).toEqual([
      [
        {
          repo: "/work/large-repo",
          mode: "calibrate",
          revision: "9f1c2e7",
          sample: { baseRevision: "origin/main", settings: settings.value },
        },
      ],
    ]);
  });

  it("hands measure each side's install and tree, the target base and the pair count", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, targetRoot] = roots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };
    const measure = vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
      run: { kind: "unprepared", refusal: { side: "head", failure: { kind: "lockfile-missing" } } },
      setUpMilliseconds: [],
      leftovers: [],
    });

    runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              repo: targetRoot,
              targetBaseRevision: "origin/main",
              baselineRevision: "9f1c2e7",
              sampleSettings: settings.value,
              measurement: { mode: "calibrate" },
            },
          }),
        },
      },
      phases: {
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: {
            outcome: "ok",
            value: {
              installs: { baseline: install, head: install },
              trees: { baseline: "4b825dc6", head: "5d1e0a2c" },
              made: { installs: [], checkouts: [] },
            },
          },
          leftovers: [],
        }),
        measure,
        count: vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue(COUNTED),
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]),
      },
      pairCount: 5,
    });

    expect(measure.mock.calls).toEqual([
      [
        {
          repo: "/work/large-repo",
          installs: { baseline: install, head: install },
          trees: { baseline: "4b825dc6", head: "5d1e0a2c" },
          baseRevision: "origin/main",
          pairCount: 5,
        },
      ],
    ]);
  });

  it("hands clean-up what was prepared once the pairs end", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/t", "/b"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, targetRoot, baselineRoot] = roots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };
    const cleanUp = vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]);

    runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              repo: targetRoot,
              targetBaseRevision: "HEAD",
              baselineRevision: "origin/main",
              sampleSettings: settings.value,
              measurement: FIVE_PERCENT_ALLOWANCES,
            },
          }),
        },
      },
      phases: {
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: {
            outcome: "ok",
            value: {
              installs: { baseline: install, head: install },
              trees: { baseline: "4b825dc6", head: "5d1e0a2c" },
              made: { installs: [install.directory], checkouts: [baselineRoot] },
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
        count: vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue(COUNTED),
        cleanUp,
      },
      pairCount: 5,
    });

    expect(cleanUp.mock.calls).toEqual([[{ repo: "/t", installs: ["/i"], checkouts: ["/b"] }]]);
  });

  it("judges the measured pairs against the allowances read from the command line", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/t"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, targetRoot] = roots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };
    const times = {
      cold: { cpuMicroseconds: 100, wallMilliseconds: 10 },
      warm: { cpuMicroseconds: 50, wallMilliseconds: 5 },
    };

    const outcome = runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              repo: targetRoot,
              targetBaseRevision: "HEAD",
              baselineRevision: "v3.0.0",
              sampleSettings: settings.value,
              measurement: {
                mode: "compare",
                allowancePercents: { coldCpu: 8, coldWall: 7, warmCpu: 6, warmWall: 6.5 },
              },
            },
          }),
        },
      },
      phases: {
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: {
            outcome: "ok",
            value: {
              installs: { baseline: install, head: install },
              trees: { baseline: "4b825dc6", head: "5d1e0a2c" },
              made: { installs: [], checkouts: [] },
            },
          },
          leftovers: [],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
          run: { kind: "measured", pairs: [{ baseline: times, head: times }] },
          setUpMilliseconds: [1],
          leftovers: [],
        }),
        count: vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue(COUNTED),
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]),
      },
      pairCount: 1,
    });

    expect(outcome).toMatchObject({
      kind: "compared",
      verdict: {
        outcome: "pass",
        measures: [
          { measure: "coldCpu", allowancePercent: 8 },
          { measure: "coldWall", allowancePercent: 7 },
          { measure: "warmCpu", allowancePercent: 6 },
          { measure: "warmWall", allowancePercent: 6.5 },
        ],
      },
      launches: { baseline: 23, head: 21 },
    });
  });

  it("measures no pairs when an Oxlint launch count fails", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/t", "/b"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, targetRoot, baselineRoot] = roots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };
    const measure = vi.fn<SpeedBaselinePhases["measure"]>();
    const count = vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue({
      launches: {
        outcome: "failed",
        error: { kind: "uncounted", side: "head", failure: { kind: "cpu-time-missing" } },
      },
      leftovers: [{ kind: "directory-unremoved", directory: baselineRoot, detail: "EBUSY" }],
    });
    const cleanUp = vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]);

    const outcome = runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              repo: targetRoot,
              targetBaseRevision: "HEAD",
              baselineRevision: "v3.0.0",
              sampleSettings: settings.value,
              measurement: { mode: "calibrate" },
            },
          }),
        },
      },
      phases: {
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: {
            outcome: "ok",
            value: {
              installs: { baseline: install, head: install },
              trees: { baseline: "4b825dc6", head: "5d1e0a2c" },
              made: { installs: [], checkouts: [] },
            },
          },
          leftovers: [],
        }),
        measure,
        count,
        cleanUp,
      },
      pairCount: 5,
    });

    expect({ outcome, measured: measure.mock.calls }).toEqual({
      outcome: {
        kind: "uncounted",
        side: "head",
        failure: { kind: "cpu-time-missing" },
        leftovers: [{ kind: "directory-unremoved", directory: "/b", detail: "EBUSY" }],
      },
      measured: [],
    });
  });

  it("counts each side's Oxlint launches on a sample of its own, after the pairs' samples", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/t", "/b"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, targetRoot, baselineRoot] = roots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };
    const count = vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue({
      launches: {
        outcome: "failed",
        error: { kind: "uncounted", side: "head", failure: { kind: "cpu-time-missing" } },
      },
      leftovers: [{ kind: "directory-unremoved", directory: baselineRoot, detail: "EBUSY" }],
    });
    const cleanUp = vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]);

    runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              repo: targetRoot,
              targetBaseRevision: "HEAD",
              baselineRevision: "v3.0.0",
              sampleSettings: settings.value,
              measurement: { mode: "calibrate" },
            },
          }),
        },
      },
      phases: {
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: {
            outcome: "ok",
            value: {
              installs: { baseline: install, head: install },
              trees: { baseline: "4b825dc6", head: "5d1e0a2c" },
              made: { installs: [], checkouts: [] },
            },
          },
          leftovers: [],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>(),
        count,
        cleanUp,
      },
      pairCount: 5,
    });

    expect(count.mock.calls).toEqual([
      [
        {
          repo: "/t",
          installs: { baseline: install, head: install },
          trees: { baseline: "4b825dc6", head: "5d1e0a2c" },
          baseRevision: "HEAD",
          sampleIndex: 5,
        },
      ],
    ]);
  });

  it("reports the preparation's, the pairs' and the clean-up's leftovers in that order", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/t", "/i", "/s", "/b"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, targetRoot, installFolder, sampleRoot, baselineFolder] =
      roots.value;

    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };

    const outcome = runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              repo: targetRoot,
              targetBaseRevision: "HEAD",
              baselineRevision: "origin/main",
              sampleSettings: settings.value,
              measurement: FIVE_PERCENT_ALLOWANCES,
            },
          }),
        },
      },
      phases: {
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: {
            outcome: "ok",
            value: {
              installs: { baseline: install, head: install },
              trees: { baseline: "4b825dc6", head: "5d1e0a2c" },
              made: { installs: [], checkouts: [] },
            },
          },
          leftovers: [{ kind: "directory-unremoved", directory: installFolder, detail: "EPERM" }],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
          run: {
            kind: "unprepared",
            refusal: { side: "head", failure: { kind: "lockfile-missing" } },
          },
          setUpMilliseconds: [],
          leftovers: [{ kind: "directory-unremoved", directory: sampleRoot, detail: "EBUSY" }],
        }),
        count: vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue(COUNTED),
        cleanUp: vi
          .fn<SpeedBaselinePhases["cleanUp"]>()
          .mockReturnValue([
            { kind: "directory-unremoved", directory: baselineFolder, detail: "EBUSY" },
          ]),
      },
      pairCount: 5,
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
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/work/index", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [indexFile, targetRoot] = roots.value;

    const measure = vi.fn<SpeedBaselinePhases["measure"]>();
    const count = vi.fn<SpeedBaselinePhases["count"]>();
    const prepare = vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
      written: {
        outcome: "failed",
        error: { side: "baseline", failure: { kind: "lockfile-missing" } },
      },
      leftovers: [{ kind: "directory-unremoved", directory: indexFile, detail: "EPERM" }],
    });

    const outcome = runSpeedBaseline({
      ports: {
        arguments: {
          read: vi.fn<SpeedBaselineArgumentsPort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              repo: targetRoot,
              targetBaseRevision: "HEAD",
              baselineRevision: "origin/main",
              sampleSettings: settings.value,
              measurement: { mode: "calibrate" },
            },
          }),
        },
      },
      phases: { prepare, measure, count, cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>() },
      pairCount: 5,
    });

    expect({
      outcome,
      prepared: prepare.mock.calls,
      measured: [...measure.mock.calls, ...count.mock.calls],
    }).toEqual({
      outcome: {
        kind: "unprepared",
        refusal: { side: "baseline", failure: { kind: "lockfile-missing" } },
        leftovers: [{ kind: "directory-unremoved", directory: "/work/index", detail: "EPERM" }],
      },
      prepared: [
        [
          {
            repo: "/work/large-repo",
            mode: "calibrate",
            revision: "origin/main",
            sample: { baseRevision: "HEAD", settings: settings.value },
          },
        ],
      ],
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
        count: vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue(COUNTED),
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>(),
      },
      pairCount: 5,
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
