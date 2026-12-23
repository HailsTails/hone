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

const TREES = { baseline: "4b825dc6", head: "5d1e0a2c" };

const NOTHING_MADE = { installs: [], checkouts: [] };

const FIVE_PERCENT_ALLOWANCES: SpeedMeasurement = {
  mode: "compare",
  allowancePercents: { coldCpu: 5, coldWall: 5, warmCpu: 5, warmWall: 5 },
};

const BASELINE_REFUSAL = { side: "baseline", failure: { kind: "lockfile-missing" } } as const;

const HEAD_REFUSAL = { side: "head", failure: { kind: "lockfile-missing" } } as const;

const UNCOUNTED_HEAD = {
  outcome: "failed",
  error: { kind: "uncounted", side: "head", failure: { kind: "cpu-time-missing" } },
} as const;

const UNPREPARED_PAIRS = {
  run: { kind: "unprepared", refusal: HEAD_REFUSAL },
  setUpMilliseconds: [],
  leftovers: [],
} as const;

const BUSY = { kind: "parser-text", parser: "node", text: "EBUSY" } as const;

const DENIED = { kind: "parser-text", parser: "node", text: "EPERM" } as const;

describe("runSpeedBaseline", () => {
  it("hands prepare the given baseline revision, the mode and the target base", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const prepare = vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
      written: { outcome: "failed", error: BASELINE_REFUSAL },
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

  it("hands measure and the launch count each side's install and tree and the target base, counting on the sample after the pairs'", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/i", "/i/hone.js", "/t"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [installRoot, installedEntry, targetRoot] = roots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };
    const installs = { baseline: install, head: install };
    const measure = vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue(UNPREPARED_PAIRS);

    const count = vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue(COUNTED);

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
            value: { installs, trees: TREES, made: NOTHING_MADE },
          },
          leftovers: [],
        }),
        measure,
        count,
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]),
      },
      pairCount: 5,
    });

    expect({ measured: measure.mock.calls, counted: count.mock.calls }).toEqual({
      measured: [
        [{ repo: "/t", installs, trees: TREES, baseRevision: "origin/main", pairCount: 5 }],
      ],
      counted: [
        [{ repo: "/t", installs, trees: TREES, baseRevision: "origin/main", sampleIndex: 5 }],
      ],
    });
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
        measure: vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue(UNPREPARED_PAIRS),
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
    const installs = { baseline: install, head: install };
    const times = {
      cold: { cpuMicroseconds: 10, wallMilliseconds: 10 },
      warm: { cpuMicroseconds: 10, wallMilliseconds: 10 },
    };
    const even = { outcome: "pass", baselineMedian: 10, headMedian: 10, ratio: 1 };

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
          written: { outcome: "ok", value: { installs, trees: TREES, made: NOTHING_MADE } },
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

    expect(outcome).toEqual({
      kind: "compared",
      verdict: {
        outcome: "pass",
        measures: [
          { measure: "coldCpu", ...even, allowancePercent: 8 },
          { measure: "coldWall", ...even, allowancePercent: 7 },
          { measure: "warmCpu", ...even, allowancePercent: 6 },
          { measure: "warmWall", ...even, allowancePercent: 6.5 },
        ],
      },
      setUp: { medianMilliseconds: 1, sampleCount: 1 },
      launches: { baseline: 23, head: 21 },
      leftovers: [],
    });
  });

  it("measures no pairs when an Oxlint launch count fails", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/t", "/i", "/i/hone.js"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, installRoot, installedEntry] = roots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };
    const measure = vi.fn<SpeedBaselinePhases["measure"]>();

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
              trees: TREES,
              made: NOTHING_MADE,
            },
          },
          leftovers: [],
        }),
        measure,
        count: vi
          .fn<SpeedBaselinePhases["count"]>()
          .mockReturnValue({ launches: UNCOUNTED_HEAD, leftovers: [] }),
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]),
      },
      pairCount: 5,
    });

    expect(measure.mock.calls).toEqual([]);
  });

  it("reports a failed launch count with the count's leftovers before the clean-up's", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/t", "/b", "/m", "/i", "/i/hone.js"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, baselineRoot, madeRoot, installRoot, installedEntry] = roots.value;
    const install = { directory: installRoot, command: installedEntry, resolvedHone: "/i/hone" };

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
              trees: TREES,
              made: NOTHING_MADE,
            },
          },
          leftovers: [],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>(),
        count: vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue({
          launches: UNCOUNTED_HEAD,
          leftovers: [{ kind: "directory-unremoved", directory: baselineRoot, detail: BUSY }],
        }),
        cleanUp: vi
          .fn<SpeedBaselinePhases["cleanUp"]>()
          .mockReturnValue([{ kind: "directory-unremoved", directory: madeRoot, detail: DENIED }]),
      },
      pairCount: 5,
    });

    expect(outcome).toEqual({
      kind: "uncounted",
      side: "head",
      failure: { kind: "cpu-time-missing" },
      leftovers: [
        { kind: "directory-unremoved", directory: "/b", detail: BUSY },
        { kind: "directory-unremoved", directory: "/m", detail: DENIED },
      ],
    });
  });

  it("reports the preparation's leftovers, then the count's, then the pairs'", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/t", "/i", "/c", "/s", "/n", "/n/hone.js"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, installRoot, countFolder, sampleRoot, installDirectory, installedEntry] =
      roots.value;
    const install = {
      directory: installDirectory,
      command: installedEntry,
      resolvedHone: "/n/hone",
    };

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
              trees: TREES,
              made: NOTHING_MADE,
            },
          },
          leftovers: [{ kind: "directory-unremoved", directory: installRoot, detail: DENIED }],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
          ...UNPREPARED_PAIRS,
          leftovers: [{ kind: "directory-unremoved", directory: sampleRoot, detail: BUSY }],
        }),
        count: vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue({
          ...COUNTED,
          leftovers: [{ kind: "directory-unremoved", directory: countFolder, detail: BUSY }],
        }),
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]),
      },
      pairCount: 5,
    });

    expect(outcome).toEqual({
      kind: "unprepared",
      refusal: HEAD_REFUSAL,
      leftovers: [
        { kind: "directory-unremoved", directory: "/i", detail: DENIED },
        { kind: "directory-unremoved", directory: "/c", detail: BUSY },
        { kind: "directory-unremoved", directory: "/s", detail: BUSY },
      ],
    });
  });

  it("reports the pairs' leftovers before the clean-up's", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/t", "/s", "/b", "/i", "/i/hone.js"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, sampleRoot, baselineFolder, installRoot, installedEntry] = roots.value;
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
              trees: TREES,
              made: NOTHING_MADE,
            },
          },
          leftovers: [],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
          ...UNPREPARED_PAIRS,
          leftovers: [{ kind: "directory-unremoved", directory: sampleRoot, detail: BUSY }],
        }),
        count: vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue(COUNTED),
        cleanUp: vi
          .fn<SpeedBaselinePhases["cleanUp"]>()
          .mockReturnValue([
            { kind: "directory-unremoved", directory: baselineFolder, detail: DENIED },
          ]),
      },
      pairCount: 5,
    });

    expect(outcome).toEqual({
      kind: "unprepared",
      refusal: HEAD_REFUSAL,
      leftovers: [
        { kind: "directory-unremoved", directory: "/s", detail: BUSY },
        { kind: "directory-unremoved", directory: "/b", detail: DENIED },
      ],
    });
  });
  it("reports the preparation's refusal and leftovers when the sides cannot be prepared", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/work/index", "/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [indexFile, targetRoot] = roots.value;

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
      phases: {
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: { outcome: "failed", error: BASELINE_REFUSAL },
          leftovers: [{ kind: "directory-unremoved", directory: indexFile, detail: DENIED }],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>(),
        count: vi.fn<SpeedBaselinePhases["count"]>(),
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>(),
      },
      pairCount: 5,
    });

    expect(outcome).toEqual({
      kind: "unprepared",
      refusal: BASELINE_REFUSAL,
      leftovers: [{ kind: "directory-unremoved", directory: "/work/index", detail: DENIED }],
    });
  });

  it("measures and counts nothing when the sides cannot be prepared", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const roots = everyOk({
      entries: ["/work/large-repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const measure = vi.fn<SpeedBaselinePhases["measure"]>();
    const count = vi.fn<SpeedBaselinePhases["count"]>();
    const prepare = vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
      written: { outcome: "failed", error: BASELINE_REFUSAL },
      leftovers: [],
    });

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
              measurement: { mode: "calibrate" },
            },
          }),
        },
      },
      phases: { prepare, measure, count, cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>() },
      pairCount: 5,
    });

    expect({
      prepared: prepare.mock.calls,
      measured: [...measure.mock.calls, ...count.mock.calls],
    }).toEqual({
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
          problem: { kind: "options-unparsed", parserText: expect.any(String) },
          usage: expect.stringContaining("--base-revision <revision>"),
        },
      },
      prepared: [],
    });
  });
});
