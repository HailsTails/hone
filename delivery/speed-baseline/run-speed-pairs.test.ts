import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { type RunSampleStage, runSpeedPairs } from "./run-speed-pairs.ts";
import type { Leftover } from "./speed-baseline-outcome.ts";

describe("runSpeedPairs", () => {
  it("runs one sample per side per pair, in ABBA order, each with its side's install and its side's tree", () => {
    const roots = everyOk({
      entries: [
        "/work/baseline",
        "/work/baseline/hone.js",
        "/work/head",
        "/work/head/hone.js",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, baselineEntry, head, headEntry] = roots.value;
    const times = {
      cold: { cpuMicroseconds: 100, wallMilliseconds: 10 },
      warm: { cpuMicroseconds: 50, wallMilliseconds: 5 },
    };
    const installs = {
      baseline: {
        directory: baseline,
        command: baselineEntry,
        resolvedHone: "/work/baseline/node_modules/hone",
      },
      head: { directory: head, command: headEntry, resolvedHone: "/work/head/node_modules/hone" },
    };
    const runSample = vi
      .fn<RunSampleStage>()
      .mockReturnValue({ kind: "measured", value: times, setUpMilliseconds: 1, leftovers: [] });

    runSpeedPairs({ runSample, installs, trees: { baseline: "5d1e", head: "9a7f" }, pairCount: 2 });

    expect(runSample.mock.calls).toEqual([
      [{ side: "baseline", sampleIndex: 0, install: installs.baseline, tree: "5d1e" }],
      [{ side: "head", sampleIndex: 0, install: installs.head, tree: "9a7f" }],
      [{ side: "head", sampleIndex: 1, install: installs.head, tree: "9a7f" }],
      [{ side: "baseline", sampleIndex: 1, install: installs.baseline, tree: "5d1e" }],
    ]);
  });

  it("pairs each side's times by side, whichever side ran first, and gathers set-up times and leftovers in run order", () => {
    const roots = everyOk({
      entries: ["/b", "/b/hone.js", "/h", "/h/hone.js", "/h/s1"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, baselineEntry, head, headEntry, secondSample] = roots.value;
    const times = {
      cold: { cpuMicroseconds: 100, wallMilliseconds: 10 },
      warm: { cpuMicroseconds: 50, wallMilliseconds: 5 },
    };
    const installs = {
      baseline: {
        directory: baseline,
        command: baselineEntry,
        resolvedHone: "/b/node_modules/hone",
      },
      head: { directory: head, command: headEntry, resolvedHone: "/h/node_modules/hone" },
    };
    const slower = {
      cold: { cpuMicroseconds: 200, wallMilliseconds: 20 },
      warm: { cpuMicroseconds: 90, wallMilliseconds: 9 },
    };
    const leftover: Leftover = {
      kind: "directory-unremoved",
      directory: secondSample,
      detail: "E",
    };
    const runSample = vi
      .fn<RunSampleStage>()
      .mockReturnValueOnce({ kind: "measured", value: times, setUpMilliseconds: 1, leftovers: [] })
      .mockReturnValueOnce({ kind: "measured", value: slower, setUpMilliseconds: 2, leftovers: [] })
      .mockReturnValueOnce({
        kind: "measured",
        value: slower,
        setUpMilliseconds: 3,
        leftovers: [leftover],
      })
      .mockReturnValueOnce({ kind: "measured", value: times, setUpMilliseconds: 4, leftovers: [] });

    const pairs = runSpeedPairs({
      runSample,
      installs,
      trees: { baseline: "5d1e", head: "9a7f" },
      pairCount: 2,
    });

    expect(pairs).toEqual({
      run: {
        kind: "measured",
        pairs: [
          { baseline: times, head: slower },
          { baseline: times, head: slower },
        ],
      },
      setUpMilliseconds: [1, 2, 3, 4],
      leftovers: [leftover],
    });
  });

  it("stops after the pair in which a check failed, keeping both sides' results", () => {
    const roots = everyOk({
      entries: [
        "/work/baseline",
        "/work/baseline/hone.js",
        "/work/head",
        "/work/head/hone.js",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, baselineEntry, head, headEntry] = roots.value;
    const times = {
      cold: { cpuMicroseconds: 100, wallMilliseconds: 10 },
      warm: { cpuMicroseconds: 50, wallMilliseconds: 5 },
    };
    const installs = {
      baseline: {
        directory: baseline,
        command: baselineEntry,
        resolvedHone: "/work/baseline/node_modules/hone",
      },
      head: { directory: head, command: headEntry, resolvedHone: "/work/head/node_modules/hone" },
    };
    const runSample = vi
      .fn<RunSampleStage>()
      .mockReturnValueOnce({ kind: "measured", value: times, setUpMilliseconds: 1, leftovers: [] })
      .mockReturnValueOnce({
        kind: "check-failed",
        failure: { kind: "check-exited", status: 2, output: "crash" },
        leftovers: [],
      });

    const pairs = runSpeedPairs({
      runSample,
      installs,
      trees: { baseline: "5d1e", head: "9a7f" },
      pairCount: 5,
    });

    expect({ pairs, samples: runSample.mock.calls.length }).toEqual({
      pairs: {
        run: {
          kind: "check-failed",
          runs: {
            baseline: { outcome: "ok", value: times },
            head: {
              outcome: "failed",
              error: { kind: "check-exited", status: 2, output: "crash" },
            },
          },
        },
        setUpMilliseconds: [1],
        leftovers: [],
      },
      samples: 2,
    });
  });

  it("stops before the second side when the first side's sample cannot be set up", () => {
    const roots = everyOk({
      entries: [
        "/work/baseline",
        "/work/baseline/hone.js",
        "/work/head",
        "/work/head/hone.js",
      ] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baseline, baselineEntry, head, headEntry] = roots.value;
    const installs = {
      baseline: {
        directory: baseline,
        command: baselineEntry,
        resolvedHone: "/work/baseline/node_modules/hone",
      },
      head: { directory: head, command: headEntry, resolvedHone: "/work/head/node_modules/hone" },
    };
    const runSample = vi.fn<RunSampleStage>().mockReturnValue({
      kind: "unprepared",
      refusal: {
        side: "baseline",
        failure: {
          kind: "package-manifest-unresolved",
          detail: { kind: "parser-text", parser: "node", text: "missing" },
        },
      },
      leftovers: [],
    });

    const pairs = runSpeedPairs({
      runSample,
      installs,
      trees: { baseline: "5d1e", head: "9a7f" },
      pairCount: 5,
    });

    expect({ pairs, samples: runSample.mock.calls.length }).toEqual({
      pairs: {
        run: {
          kind: "unprepared",
          refusal: {
            side: "baseline",
            failure: {
              kind: "package-manifest-unresolved",
              detail: { kind: "parser-text", parser: "node", text: "missing" },
            },
          },
          leftovers: [],
        },
        setUpMilliseconds: [],
        leftovers: [],
      },
      samples: 1,
    });
  });
});
