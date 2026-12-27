import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import type { ClockPort } from "./clock-port.ts";
import type { HoneCheckPort } from "./hone-check-port.ts";
import { runTimedChecks } from "./run-timed-checks.ts";

describe("runTimedChecks", () => {
  it("times a cold then a warm check of the sample with the given command and temporary folder", () => {
    const sampleTemporary = createAbsoluteRoot("/work/sample/.tmp");
    assert(sampleTemporary.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const sample = createAbsoluteRoot("/work/sample");
    assert(sample.outcome === "ok");
    const checkRun = vi
      .fn<HoneCheckPort["run"]>()
      .mockReturnValueOnce({ outcome: "ok", value: 40_000_000 })
      .mockReturnValueOnce({ outcome: "ok", value: 30_000_000 });

    const times = runTimedChecks({
      ports: {
        checks: { run: checkRun },
        clock: {
          read: vi
            .fn<ClockPort["read"]>()
            .mockReturnValueOnce(0)
            .mockReturnValueOnce(30_000)
            .mockReturnValueOnce(30_000)
            .mockReturnValueOnce(55_000),
        },
      },
      temporaryFolder: sampleTemporary.value,
      command: headEntry.value,
      copy: sample.value,
      baseRevision: "a4af1c897",
    });

    expect({ times, checked: checkRun.mock.calls }).toEqual({
      times: {
        outcome: "ok",
        value: {
          cold: { cpuMicroseconds: 40_000_000, wallMilliseconds: 30_000 },
          warm: { cpuMicroseconds: 30_000_000, wallMilliseconds: 25_000 },
        },
      },
      checked: [
        [
          {
            command: "/work/head/hone.js",
            repo: "/work/sample",
            baseRevision: "a4af1c897",
            temporaryFolder: "/work/sample/.tmp",
          },
        ],
        [
          {
            command: "/work/head/hone.js",
            repo: "/work/sample",
            baseRevision: "a4af1c897",
            temporaryFolder: "/work/sample/.tmp",
          },
        ],
      ],
    });
  });

  it("skips the warm check when the cold check fails", () => {
    const sampleTemporary = createAbsoluteRoot("/work/sample/.tmp");
    assert(sampleTemporary.outcome === "ok");
    const headEntry = createAbsoluteRoot("/work/head/hone.js");
    assert(headEntry.outcome === "ok");
    const sample = createAbsoluteRoot("/work/sample");
    assert(sample.outcome === "ok");
    const checkRun = vi.fn<HoneCheckPort["run"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "check-exited", status: 2, output: "crash" },
    });

    const times = runTimedChecks({
      ports: {
        checks: { run: checkRun },
        clock: { read: vi.fn<ClockPort["read"]>().mockReturnValue(0) },
      },
      temporaryFolder: sampleTemporary.value,
      command: headEntry.value,
      copy: sample.value,
      baseRevision: "a4af1c897",
    });

    expect({ times, checks: checkRun.mock.calls.length }).toEqual({
      times: { outcome: "failed", error: { kind: "check-exited", status: 2, output: "crash" } },
      checks: 1,
    });
  });
});
