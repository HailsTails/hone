import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../src/domain/repository/absolute-paths.ts";
import { createRepoPath } from "../../src/domain/repository/repo-path.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createCommandLineArgumentsPort } from "./command-line-adapter.ts";
import type { LaunchCounts } from "./count-oxlint-launches.ts";
import { runSpeedBaseline, type SpeedBaselinePhases } from "./run-speed-baseline.ts";
import type {
  SpeedBaselineArguments,
  SpeedBaselineArgumentsPort,
  SpeedMeasurement,
} from "./speed-baseline-arguments-port.ts";

const SAMPLE_SETTINGS = "delivery/speed-baseline/oxlint-sample-settings.json";

const COUNTED: LaunchCounts = {
  launches: { outcome: "ok", value: { counted: "counted", launches: { baseline: 23, head: 21 } } },
  leftovers: [],
};

const TREES = { baseline: "4b825dc6", head: "5d1e0a2c" };

const NOTHING_MADE = { installs: [], checkouts: [] };

const createArgumentsPort = (
  baselineArguments: SpeedBaselineArguments,
): SpeedBaselineArgumentsPort => ({
  read: () => ({ outcome: "ok", value: baselineArguments }),
});

const FIVE_PERCENT_ALLOWANCES: SpeedMeasurement = {
  mode: "compare",
  allowancePercents: { coldCpu: 5, coldWall: 5, warmCpu: 5, warmWall: 5 },
};

const MISSING_LOCKFILE = { side: "head", failure: { kind: "lockfile-missing" } } as const;

const INSTALL_PATHS = { root: "/i", entry: "/i/hone.js", targetRoot: "/t" };

describe("runSpeedBaseline", () => {
  it("refuses as the head, and prepares nothing, when the head's sample settings cannot be read", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");
    const readSample = vi.fn<SpeedBaselinePhases["readSample"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "sample-settings-unread",
        path: "/work/hone/delivery/speed-baseline/oxlint-sample-settings.json",
        detail: "ENOENT",
      },
    });
    const prepare = vi.fn<SpeedBaselinePhases["prepare"]>();

    const outcome = runSpeedBaseline({
      ports: {
        arguments: createArgumentsPort({
          repo: targetRoot.value,
          targetBaseRevision: "origin/main",
          baselineRevision: "9f1c2e7",
          sampleSettings: settings.value,
          measurement: { mode: "calibrate" },
        }),
      },
      phases: {
        readSample,
        prepare,
        measure: vi.fn<SpeedBaselinePhases["measure"]>(),
        count: vi.fn<SpeedBaselinePhases["count"]>(),
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>(),
      },
      pairCount: 5,
    });

    expect({ outcome, read: readSample.mock.calls, prepared: prepare.mock.calls }).toEqual({
      outcome: {
        kind: "unprepared",
        refusal: {
          side: "head",
          failure: {
            kind: "sample-settings-unread",
            path: "/work/hone/delivery/speed-baseline/oxlint-sample-settings.json",
            detail: "ENOENT",
          },
        },
        leftovers: [],
      },
      read: [[{ settings: "delivery/speed-baseline/oxlint-sample-settings.json" }]],
      prepared: [],
    });
  });

  it("hands prepare the given baseline revision, the mode and the target base", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const targetRoot = createAbsoluteRoot("/work/large-repo");
    assert(targetRoot.outcome === "ok");

    const prepare = vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
      written: {
        outcome: "failed",
        error: { side: "baseline", failure: { kind: "lockfile-missing" } },
      },
      leftovers: [],
    });

    runSpeedBaseline({
      ports: {
        arguments: createArgumentsPort({
          repo: targetRoot.value,
          targetBaseRevision: "origin/main",
          baselineRevision: "9f1c2e7",
          sampleSettings: settings.value,
          measurement: { mode: "calibrate" },
        }),
      },
      phases: {
        readSample: () => ({ outcome: "ok", value: ["oxlint"] }),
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

  it("hands measure and the launch count each side's install and tree and the target base, and the count the sample's engines, counting on the sample after the pairs'", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const paths = INSTALL_PATHS;
    assert(areAbsolutePaths(paths));
    const install = { directory: paths.root, command: paths.entry, resolvedHone: "/i/hone" };
    const installs = { baseline: install, head: install };
    const measure = vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
      run: { kind: "unprepared", refusal: MISSING_LOCKFILE },
      setUpMilliseconds: [],
      leftovers: [],
    });

    const count = vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue(COUNTED);

    runSpeedBaseline({
      ports: {
        arguments: createArgumentsPort({
          repo: paths.targetRoot,
          targetBaseRevision: "origin/main",
          baselineRevision: "9f1c2e7",
          sampleSettings: settings.value,
          measurement: { mode: "calibrate" },
        }),
      },
      phases: {
        readSample: () => ({ outcome: "ok", value: ["oxlint"] }),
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
        [
          {
            repo: "/t",
            installs,
            trees: TREES,
            baseRevision: "origin/main",
            sampleIndex: 5,
            engines: ["oxlint"],
          },
        ],
      ],
    });
  });

  it("hands clean-up what was prepared once the pairs end", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const paths = { ...INSTALL_PATHS, baselineRoot: "/b" };
    assert(areAbsolutePaths(paths));
    const install = { directory: paths.root, command: paths.entry, resolvedHone: "/i/hone" };
    const cleanUp = vi.fn<SpeedBaselinePhases["cleanUp"]>().mockReturnValue([]);

    runSpeedBaseline({
      ports: {
        arguments: createArgumentsPort({
          repo: paths.targetRoot,
          targetBaseRevision: "HEAD",
          baselineRevision: "origin/main",
          sampleSettings: settings.value,
          measurement: FIVE_PERCENT_ALLOWANCES,
        }),
      },
      phases: {
        readSample: () => ({ outcome: "ok", value: ["oxlint"] }),
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: {
            outcome: "ok",
            value: {
              installs: { baseline: install, head: install },
              trees: { baseline: "4b825dc6", head: "5d1e0a2c" },
              made: { installs: [install.directory], checkouts: [paths.baselineRoot] },
            },
          },
          leftovers: [],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
          run: { kind: "unprepared", refusal: MISSING_LOCKFILE },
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
    const paths = INSTALL_PATHS;
    assert(areAbsolutePaths(paths));
    const install = { directory: paths.root, command: paths.entry, resolvedHone: "/i/hone" };
    const installs = { baseline: install, head: install };
    const time = { cpuMicroseconds: 1, wallMilliseconds: 1 };
    const times = { cold: time, warm: time };
    const judged = { outcome: "pass", baselineMedian: 1, headMedian: 1, ratio: 1 } as const;

    const outcome = runSpeedBaseline({
      ports: {
        arguments: createArgumentsPort({
          repo: paths.targetRoot,
          targetBaseRevision: "HEAD",
          baselineRevision: "v3.0.0",
          sampleSettings: settings.value,
          measurement: {
            mode: "compare",
            allowancePercents: { coldCpu: 8, coldWall: 7, warmCpu: 6, warmWall: 6.5 },
          },
        }),
      },
      phases: {
        readSample: () => ({ outcome: "ok", value: ["oxlint"] }),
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
          { measure: "coldCpu", ...judged, allowancePercent: 8 },
          { measure: "coldWall", ...judged, allowancePercent: 7 },
          { measure: "warmCpu", ...judged, allowancePercent: 6 },
          { measure: "warmWall", ...judged, allowancePercent: 6.5 },
        ],
      },
      setUp: { medianMilliseconds: 1, sampleCount: 1 },
      launches: { counted: "counted", launches: { baseline: 23, head: 21 } },
      leftovers: [],
    });
  });

  it("measures no pairs, and still cleans up, when an Oxlint launch count fails", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const paths = { ...INSTALL_PATHS, baselineRoot: "/b", madeRoot: "/m" };
    assert(areAbsolutePaths(paths));
    const install = { directory: paths.root, command: paths.entry, resolvedHone: "/i/hone" };
    const installs = { baseline: install, head: install };
    const measure = vi.fn<SpeedBaselinePhases["measure"]>();
    const count = vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue({
      launches: {
        outcome: "failed",
        error: { kind: "uncounted", side: "head", failure: { kind: "cpu-time-missing" } },
      },
      leftovers: [{ kind: "directory-unremoved", directory: paths.baselineRoot, detail: "EBUSY" }],
    });
    const cleanUp = vi
      .fn<SpeedBaselinePhases["cleanUp"]>()
      .mockReturnValue([
        { kind: "directory-unremoved", directory: paths.madeRoot, detail: "EPERM" },
      ]);

    const outcome = runSpeedBaseline({
      ports: {
        arguments: createArgumentsPort({
          repo: paths.targetRoot,
          targetBaseRevision: "HEAD",
          baselineRevision: "v3.0.0",
          sampleSettings: settings.value,
          measurement: { mode: "calibrate" },
        }),
      },
      phases: {
        readSample: () => ({ outcome: "ok", value: ["oxlint"] }),
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: { outcome: "ok", value: { installs, trees: TREES, made: NOTHING_MADE } },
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
        leftovers: [
          { kind: "directory-unremoved", directory: "/b", detail: "EBUSY" },
          { kind: "directory-unremoved", directory: "/m", detail: "EPERM" },
        ],
      },
      measured: [],
    });
  });

  it("reports the preparation's, the count's, the pairs' and the clean-up's leftovers in that order", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const paths = { ...INSTALL_PATHS, sample: "/s", base: "/b", count: "/c" };
    assert(areAbsolutePaths(paths));

    const install = { directory: paths.root, command: paths.entry, resolvedHone: "/i/hone" };
    const installs = { baseline: install, head: install };

    const outcome = runSpeedBaseline({
      ports: {
        arguments: createArgumentsPort({
          repo: paths.targetRoot,
          targetBaseRevision: "HEAD",
          baselineRevision: "origin/main",
          sampleSettings: settings.value,
          measurement: FIVE_PERCENT_ALLOWANCES,
        }),
      },
      phases: {
        readSample: () => ({ outcome: "ok", value: ["oxlint"] }),
        prepare: vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
          written: { outcome: "ok", value: { installs, trees: TREES, made: NOTHING_MADE } },
          leftovers: [{ kind: "directory-unremoved", directory: paths.root, detail: "EPERM" }],
        }),
        measure: vi.fn<SpeedBaselinePhases["measure"]>().mockReturnValue({
          run: { kind: "unprepared", refusal: MISSING_LOCKFILE },
          setUpMilliseconds: [],
          leftovers: [{ kind: "directory-unremoved", directory: paths.sample, detail: "EBUSY" }],
        }),
        count: vi.fn<SpeedBaselinePhases["count"]>().mockReturnValue({
          ...COUNTED,
          leftovers: [{ kind: "directory-unremoved", directory: paths.count, detail: "ENOTEMPTY" }],
        }),
        cleanUp: vi
          .fn<SpeedBaselinePhases["cleanUp"]>()
          .mockReturnValue([
            { kind: "directory-unremoved", directory: paths.base, detail: "EBUSY" },
          ]),
      },
      pairCount: 5,
    });

    expect(outcome).toEqual({
      kind: "unprepared",
      refusal: { side: "head", failure: { kind: "lockfile-missing" } },
      leftovers: [
        { kind: "directory-unremoved", directory: "/i", detail: "EPERM" },
        { kind: "directory-unremoved", directory: "/c", detail: "ENOTEMPTY" },
        { kind: "directory-unremoved", directory: "/s", detail: "EBUSY" },
        { kind: "directory-unremoved", directory: "/b", detail: "EBUSY" },
      ],
    });
  });
  it("measures nothing and reports the preparation's refusal when the sides cannot be prepared", () => {
    const settings = createRepoPath(SAMPLE_SETTINGS);
    assert(settings.outcome === "ok");
    const paths = { indexFile: "/work/index", targetRoot: "/work/large-repo" };
    assert(areAbsolutePaths(paths));

    const measure = vi.fn<SpeedBaselinePhases["measure"]>();
    const count = vi.fn<SpeedBaselinePhases["count"]>();
    const prepare = vi.fn<SpeedBaselinePhases["prepare"]>().mockReturnValue({
      written: {
        outcome: "failed",
        error: { side: "baseline", failure: { kind: "lockfile-missing" } },
      },
      leftovers: [{ kind: "directory-unremoved", directory: paths.indexFile, detail: "EPERM" }],
    });

    const outcome = runSpeedBaseline({
      ports: {
        arguments: createArgumentsPort({
          repo: paths.targetRoot,
          targetBaseRevision: "HEAD",
          baselineRevision: "origin/main",
          sampleSettings: settings.value,
          measurement: { mode: "calibrate" },
        }),
      },
      phases: {
        readSample: () => ({ outcome: "ok", value: ["oxlint"] }),
        prepare,
        measure,
        count,
        cleanUp: vi.fn<SpeedBaselinePhases["cleanUp"]>(),
      },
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
        readSample: () => ({ outcome: "ok", value: ["oxlint"] }),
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
