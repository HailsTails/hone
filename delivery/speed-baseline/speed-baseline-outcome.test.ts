import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import {
  type LaunchCountFailure,
  mapLaunchCountFailureToOutcome,
  mapPairsRunToSpeedBaselineOutcome,
} from "./speed-baseline-outcome.ts";
import type { createSpeedVerdict } from "./speed-verdict.ts";

describe("mapPairsRunToSpeedBaselineOutcome", () => {
  it("gives the verdict on the measured pairs, with the median set-up time and the leftovers, when comparing", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/index"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, indexFile] = roots.value;

    const createVerdict = vi
      .fn<typeof createSpeedVerdict>()
      .mockReturnValue({ outcome: "pass", measures: [] });
    const pair = {
      baseline: {
        cold: { cpuMicroseconds: 100, wallMilliseconds: 100 },
        warm: { cpuMicroseconds: 100, wallMilliseconds: 100 },
      },
      head: {
        cold: { cpuMicroseconds: 110, wallMilliseconds: 100 },
        warm: { cpuMicroseconds: 100, wallMilliseconds: 100 },
      },
    };

    const outcome = mapPairsRunToSpeedBaselineOutcome({
      run: { kind: "measured", pairs: [pair] },
      measurement: {
        mode: "compare",
        allowancePercents: { coldCpu: 5, coldWall: 5, warmCpu: 5, warmWall: 5 },
      },
      repo: targetRoot,
      setUpMilliseconds: [12_000, 16_000, 13_000],
      launches: { baseline: 23, head: 21 },
      leftovers: [
        {
          kind: "directory-unremoved",
          directory: indexFile,
          detail: { kind: "parser-text", parser: "node", text: "EPERM" },
        },
      ],
      createVerdict,
    });

    expect({ outcome, judged: createVerdict.mock.calls }).toEqual({
      outcome: {
        kind: "compared",
        verdict: { outcome: "pass", measures: [] },
        setUp: { medianMilliseconds: 13_000, sampleCount: 3 },
        launches: { baseline: 23, head: 21 },
        leftovers: [
          {
            kind: "directory-unremoved",
            directory: "/work/index",
            detail: { kind: "parser-text", parser: "node", text: "EPERM" },
          },
        ],
      },
      judged: [
        [
          {
            pairs: [pair],
            allowancePercents: { coldCpu: 5, coldWall: 5, warmCpu: 5, warmWall: 5 },
          },
        ],
      ],
    });
  });

  it("gives each measure's spread, with no verdict, when calibrating", () => {
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const createVerdict = vi.fn<typeof createSpeedVerdict>();

    const outcome = mapPairsRunToSpeedBaselineOutcome({
      run: {
        kind: "measured",
        pairs: [
          {
            baseline: {
              cold: { cpuMicroseconds: 100, wallMilliseconds: 100 },
              warm: { cpuMicroseconds: 100, wallMilliseconds: 100 },
            },
            head: {
              cold: { cpuMicroseconds: 100, wallMilliseconds: 100 },
              warm: { cpuMicroseconds: 100, wallMilliseconds: 100 },
            },
          },
        ],
      },
      measurement: { mode: "calibrate" },
      repo: targetRoot,
      setUpMilliseconds: [12_000],
      launches: { baseline: 23, head: 21 },
      leftovers: [],
      createVerdict,
    });

    expect({ outcome, judged: createVerdict.mock.calls }).toEqual({
      outcome: {
        kind: "calibrated",
        spreads: [
          { measure: "coldCpu", spreadPercent: 0, widestPairPercent: 0, allowancePercent: 0 },
          { measure: "coldWall", spreadPercent: 0, widestPairPercent: 0, allowancePercent: 0 },
          { measure: "warmCpu", spreadPercent: 0, widestPairPercent: 0, allowancePercent: 0 },
          { measure: "warmWall", spreadPercent: 0, widestPairPercent: 0, allowancePercent: 0 },
        ],
        setUp: { medianMilliseconds: 12_000, sampleCount: 1 },
        launches: { baseline: 23, head: 21 },
        leftovers: [],
      },
      judged: [],
    });
  });

  it("keeps each side's check result when a check failed", () => {
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const outcome = mapPairsRunToSpeedBaselineOutcome({
      run: {
        kind: "check-failed",
        runs: {
          baseline: {
            outcome: "ok",
            value: {
              cold: { cpuMicroseconds: 100, wallMilliseconds: 100 },
              warm: { cpuMicroseconds: 100, wallMilliseconds: 100 },
            },
          },
          head: { outcome: "failed", error: { kind: "check-exited", status: 2, output: "crash" } },
        },
      },
      measurement: {
        mode: "compare",
        allowancePercents: { coldCpu: 5, coldWall: 5, warmCpu: 5, warmWall: 5 },
      },
      repo: targetRoot,
      setUpMilliseconds: [],
      launches: { baseline: 23, head: 21 },
      leftovers: [],
      createVerdict: vi.fn<typeof createSpeedVerdict>(),
    });

    expect(outcome).toEqual({
      kind: "check-failed",
      repo: "/work/large-repo",
      runs: {
        baseline: {
          outcome: "ok",
          value: {
            cold: { cpuMicroseconds: 100, wallMilliseconds: 100 },
            warm: { cpuMicroseconds: 100, wallMilliseconds: 100 },
          },
        },
        head: { outcome: "failed", error: { kind: "check-exited", status: 2, output: "crash" } },
      },
      leftovers: [],
    });
  });

  it.each([
    {
      failure: {
        kind: "unprepared",
        refusal: { side: "head", failure: { kind: "lockfile-missing" } },
      },
      leftover: "/work/install",
      outcome: {
        kind: "unprepared",
        refusal: { side: "head", failure: { kind: "lockfile-missing" } },
        leftovers: [
          {
            kind: "directory-unremoved",
            directory: "/work/install",
            detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
          },
        ],
      },
    },
    {
      failure: { kind: "uncounted", side: "baseline", failure: { kind: "cpu-time-missing" } },
      leftover: "/work/count",
      outcome: {
        kind: "uncounted",
        side: "baseline",
        failure: { kind: "cpu-time-missing" },
        leftovers: [
          {
            kind: "directory-unremoved",
            directory: "/work/count",
            detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
          },
        ],
      },
    },
  ] satisfies readonly {
    readonly failure: LaunchCountFailure;
    readonly leftover: "/work/install" | "/work/count";
    readonly outcome: unknown;
  }[])(
    "gives a failed launch count as its own outcome, with its leftovers: $failure.kind",
    ({ failure, leftover, outcome }) => {
      const directory = createAbsoluteRoot(leftover);
      assert(directory.outcome === "ok");

      const counted = mapLaunchCountFailureToOutcome({
        failure,
        leftovers: [
          {
            kind: "directory-unremoved",
            directory: directory.value,
            detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
          },
        ],
      });

      expect(counted).toEqual(outcome);
    },
  );
});
