import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import type { SpeedBaselineOutcome } from "./speed-baseline-outcome.ts";
import {
  mapPreparationFailureToText,
  mapSpeedBaselineOutcomeToReport,
} from "./speed-baseline-report.ts";

describe("mapSpeedBaselineOutcomeToReport", () => {
  it("prints the four verdicts and the set-up per sample, and exits 0 when all pass", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "compared",
      verdict: {
        outcome: "pass",
        measures: [
          {
            measure: "coldCpu",
            outcome: "pass",
            baselineMedian: 40_000_000,
            headMedian: 40_000_000,
            ratio: 1,
            allowancePercent: 5,
          },
          {
            measure: "coldWall",
            outcome: "pass",
            baselineMedian: 30_000,
            headMedian: 30_000,
            ratio: 1,
            allowancePercent: 5,
          },
          {
            measure: "warmCpu",
            outcome: "pass",
            baselineMedian: 30_000_000,
            headMedian: 30_000_000,
            ratio: 1,
            allowancePercent: 5,
          },
          {
            measure: "warmWall",
            outcome: "pass",
            baselineMedian: 25_000,
            headMedian: 25_000,
            ratio: 1,
            allowancePercent: 5,
          },
        ],
      },
      setUp: { medianMilliseconds: 21_000, sampleCount: 3 },
      launches: { counted: "counted", launches: { baseline: 23, head: 21 } },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: expect.stringMatching(
        /^speed-baseline: cold CPU: pass, [^\d\n]*\b40000 ms\b[^\d\n]*\b40000 ms\b[^\d\n]*\b1\.000\b[^\d\n+]*0\.0%[^\d\n]*\b5%[^\n]*\nspeed-baseline: cold wall: pass, [^\d\n]*\b30000 ms\b[^\d\n]*\b30000 ms\b[^\d\n]*\b1\.000\b[^\d\n+]*0\.0%[^\d\n]*\b5%[^\n]*\nspeed-baseline: warm CPU: pass, [^\d\n]*\b30000 ms\b[^\d\n]*\b30000 ms\b[^\d\n]*\b1\.000\b[^\d\n+]*0\.0%[^\d\n]*\b5%[^\n]*\nspeed-baseline: warm wall: pass, [^\d\n]*\b25000 ms\b[^\d\n]*\b25000 ms\b[^\d\n]*\b1\.000\b[^\d\n+]*0\.0%[^\d\n]*\b5%[^\n]*\nspeed-baseline: pass\nspeed-baseline: [^\d\n]*\b21\.0 s\b[^\d\n]*\b3\b[^\n]*\nspeed-baseline: [^\d\n]*\bOxlint\b[^\d\n]*\bbaseline 23\b[^\d\n]*\bhead 21\n$/u,
      ),
      error: "",
      exitCode: 0,
    });
  });

  it("exits 1 when a verdict fails, and names what it left behind", () => {
    const roots = everyOk({ entries: ["/work/copy"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [sampleCopy] = roots.value;

    const outcome: SpeedBaselineOutcome = {
      kind: "compared",
      verdict: {
        outcome: "fail",
        measures: [
          {
            measure: "coldCpu",
            outcome: "fail",
            baselineMedian: 40_000_000,
            headMedian: 48_000_000,
            ratio: 1.2,
            allowancePercent: 5,
          },
        ],
      },
      setUp: { medianMilliseconds: 20_000, sampleCount: 1 },
      launches: { counted: "counted", launches: { baseline: 23, head: 21 } },
      leftovers: [{ kind: "directory-unremoved", directory: sampleCopy, detail: "EBUSY" }],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: expect.stringMatching(
        /^speed-baseline: cold CPU: fail, [^\d\n]*\b40000 ms\b[^\d\n]*\b48000 ms\b[^\d\n]*\b1\.200\b[^\d\n+]*\+20\.0%[^\d\n]*\b5%[^\n]*\nspeed-baseline: fail\nspeed-baseline: [^\d\n]*\b20\.0 s\b[^\d\n]*\b1\b[^\n]*\nspeed-baseline: [^\d\n]*\bOxlint\b[^\d\n]*\bbaseline 23\b[^\d\n]*\bhead 21\n$/u,
      ),
      error: expect.stringMatching(/^speed-baseline: \/work\/copy\b[^\n]*\bEBUSY\n$/u),
      exitCode: 1,
    });
  });

  it("prints the Oxlint launches as not applicable when the sample runs no check on oxlint", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "compared",
      verdict: {
        outcome: "pass",
        measures: [
          {
            measure: "warmWall",
            outcome: "pass",
            baselineMedian: 40_000,
            headMedian: 40_400,
            ratio: 1.01,
            allowancePercent: 6,
          },
        ],
      },
      setUp: { medianMilliseconds: 20_000, sampleCount: 10 },
      launches: { counted: "not-applicable" },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: expect.stringMatching(/\nspeed-baseline: [^\d\n]*\bOxlint\b[^\d\n]*\n$/u),
      error: "",
      exitCode: 0,
    });
  });

  it("names the head's sample settings Hone refuses, and exits 3", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "head",
        failure: {
          kind: "sample-settings-refused",
          path: "/work/hone/delivery/speed-baseline/oxlint-sample-settings.json",
          fault: { kind: "reserved-rule-set-name", name: "hone" },
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^:\n]*\bhead\b[^:\n]*: [^\n]*\/work\/hone\/delivery\/speed-baseline\/oxlint-sample-settings\.json\b[^\n]*\bhone\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("reports an index directory allocation failure without a leftover", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "target",
        failure: {
          kind: "target-index-directory-uncreatable",
          detail: "temporary root unavailable",
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^:\n]*\btarget\b[^:\n]*: [^\n]*\btemporary root unavailable\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("prints a registered checkout beside its original Git failure", () => {
    const roots = everyOk({
      entries: ["/work/hone/baseline"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [baselineCheckout] = roots.value;

    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "baseline",
        failure: {
          kind: "baseline-checkout-left-registered",
          directory: baselineCheckout,
          command: { kind: "exited", status: 1, output: "hook refused\n" },
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^:\n]*\bbaseline\b[^:\n]*: [^\n]*\b1\b[^\n]*\bhook refused\nspeed-baseline: [^\n]*\/work\/hone\/baseline\b[^\n]*\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("prints each measure's spread and exits 0 when calibrating", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "calibrated",
      spreads: [
        { measure: "warmWall", spreadPercent: 3.2, widestPairPercent: 7.5, allowancePercent: 4 },
      ],
      setUp: { medianMilliseconds: 20_000, sampleCount: 1 },
      launches: { counted: "counted", launches: { baseline: 23, head: 21 } },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: expect.stringMatching(
        /^speed-baseline calibration: warm wall\b[^\d\n]*\b3\.2%[^\d\n]*\b7\.5%[^\d\n]*\b4%[^\n]*\nspeed-baseline: [^\d\n]*\b20\.0 s\b[^\d\n]*\b1\b[^\n]*\nspeed-baseline: [^\d\n]*\bOxlint\b[^\d\n]*\bbaseline 23\b[^\d\n]*\bhead 21\n$/u,
      ),
      error: "",
      exitCode: 0,
    });
  });

  it("prints the usage and exits 2 when the command line is refused", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "usage-refused",
      refusal: {
        kind: "usage-refused",
        detail: "Unknown option '--pairs'",
        usage: "usage: speed-baseline --repo <dir>\n",
      },
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: "Unknown option '--pairs'\nusage: speed-baseline --repo <dir>\n",
      exitCode: 2,
    });
  });

  it("names the lockfile it refuses and each one it supports, and exits 3", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "head",
        failure: { kind: "lockfile-unsupported", lockfile: "package-lock.json" },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^:\n]*\bhead\b[^:\n]*: [^\n]*\bpackage-lock\.json\b[^\n]*\bpnpm-lock\.yaml\b[^\n]*\bbun\.lock\b[^\n]*\bbun\.lockb\b[^\n]*\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("refuses with exit 3 when a sample's Hone resolves to a different file from its side's install", () => {
    const roots = everyOk({
      entries: ["/work/hone-speed-head"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [headTree] = roots.value;

    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "head",
        failure: {
          kind: "hone-outside-install",
          resolved: "/work/large-repo/node_modules/@hailstails/hone/package.json",
          installResolved: "/work/hone-speed-head/node_modules/@hailstails/hone/package.json",
          install: headTree,
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^:\n]*\bhead\b[^:\n]*: [^\n]*\/work\/large-repo\/node_modules\/@hailstails\/hone\/package\.json\b[^\n]*\/work\/hone-speed-head\/node_modules\/@hailstails\/hone\/package\.json\b[^\n]*\/work\/hone-speed-head(?!\/)[^\n]*\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("names a set-up command's status and output", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "baseline",
        failure: {
          kind: "hone-uninstalled",
          command: { kind: "exited", status: 1, output: "error: not in the cache\n" },
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^:\n]*\bbaseline\b[^:\n]*: [^\n]*\b1\b[^\n]*\berror: not in the cache\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("names which of the side's own hone commands failed on its install, and exits 3", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "head",
        failure: {
          kind: "hone-command-failed",
          subcommand: "record-debt",
          command: { kind: "exited", status: 2, output: "load failure\n" },
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^:\n]*\bhead\b[^:\n]*: [^\n]*\brecord-debt\b[^\n]*\b2\b[^\n]*\bload failure\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("names the check in the head's sample that the baseline's Hone cannot run, and exits 3", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "baseline",
        failure: {
          kind: "hone-command-failed",
          subcommand: "project",
          command: {
            kind: "exited",
            status: 2,
            output: "load failure: unknown-check wide-input#unread-parameter\n",
          },
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringContaining("wide-input#unread-parameter"),
      exitCode: 3,
    });
  });

  it("names the head's sample settings when they cannot be read, and exits 3", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "baseline",
        failure: {
          kind: "sample-settings-unread",
          path: "/work/hone/delivery/speed-baseline/sample-settings.json",
          detail: "ENOENT",
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^:\n]*\bbaseline\b[^:\n]*: [^\n]*\/work\/hone\/delivery\/speed-baseline\/sample-settings\.json\b[^\n]*\bENOENT\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("names where a side could not write the sample settings, and exits 3", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "head",
        failure: {
          kind: "sample-settings-unwritten",
          path: "/work/install/hone.config.json",
          detail: "EACCES",
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^:\n]*\bhead\b[^:\n]*: [^\n]*\/work\/install\/hone\.config\.json\b[^\n]*\bEACCES\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("exits 3, as unmeasured and not as a slowdown, when only the head could not check", () => {
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const outcome: SpeedBaselineOutcome = {
      kind: "check-failed",
      repo: targetRoot,
      runs: {
        baseline: {
          outcome: "ok",
          value: {
            cold: { cpuMicroseconds: 1, wallMilliseconds: 1 },
            warm: { cpuMicroseconds: 1, wallMilliseconds: 1 },
          },
        },
        head: { outcome: "failed", error: { kind: "check-exited", status: 2, output: "crash" } },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^\n]*\bhead\b[^\n]*\/work\/large-repo\b[^\n]*\b2\b[^\n]*\bcrash\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("says the baseline fails where the head passes, and exits 3, when only the baseline could not check", () => {
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const outcome: SpeedBaselineOutcome = {
      kind: "check-failed",
      repo: targetRoot,
      runs: {
        baseline: {
          outcome: "failed",
          error: { kind: "check-exited", status: 2, output: "old records" },
        },
        head: {
          outcome: "ok",
          value: {
            cold: { cpuMicroseconds: 1, wallMilliseconds: 1 },
            warm: { cpuMicroseconds: 1, wallMilliseconds: 1 },
          },
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^\n]*\bbaseline\b[^\n]*\/work\/large-repo\b[^\n]*\b2\b[^\n]*\bold records\n.+[^\n]*\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("names one failure for both sides, and exits 3, when they exited with the same status", () => {
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const outcome: SpeedBaselineOutcome = {
      kind: "check-failed",
      repo: targetRoot,
      runs: {
        baseline: {
          outcome: "failed",
          error: { kind: "check-exited", status: 2, output: "no config" },
        },
        head: {
          outcome: "failed",
          error: { kind: "check-exited", status: 2, output: "no config file" },
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^\n]*\/work\/large-repo\b[^\n]*\b2\b[^\n]*\bno config\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("names each side's failure, and exits 3, when they failed differently", () => {
    const roots = everyOk({
      entries: ["/work/large-repo", "/work/sample"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [targetRoot, sample] = roots.value;

    const outcome: SpeedBaselineOutcome = {
      kind: "check-failed",
      repo: targetRoot,
      runs: {
        baseline: { outcome: "failed", error: { kind: "cpu-time-missing" } },
        head: { outcome: "failed", error: { kind: "check-exited", status: 2, output: "crash" } },
      },
      leftovers: [{ kind: "directory-unremoved", directory: sample, detail: "EBUSY" }],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^\n]*\bhead\b[^\n]*\/work\/large-repo\b[^\n]*\b2\b[^\n]*\bcrash\nspeed-baseline: [^\n]*\bbaseline\b[^\n]*\/work\/large-repo\b.+[^\n]*\nspeed-baseline: \/work\/sample\b[^\n]*\bEBUSY\n$/u,
      ),
      exitCode: 3,
    });
  });

  it("names the side whose check failed while its Oxlint launches were counted, with the leftovers, and exits 3", () => {
    const roots = everyOk({ entries: ["/work/count"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [countSample] = roots.value;

    const outcome: SpeedBaselineOutcome = {
      kind: "uncounted",
      side: "head",
      failure: { kind: "oxlint-launches-unread", path: "/t/oxlint-launches", detail: "ENOENT" },
      leftovers: [{ kind: "directory-unremoved", directory: countSample, detail: "EBUSY" }],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(
        /^speed-baseline: [^\n]*\bhead\b[^\n]*\/t\/oxlint-launches\b[^\n]*\bENOENT\b.*[^\n]*\nspeed-baseline: \/work\/count\b[^\n]*\bEBUSY\n$/u,
      ),
      exitCode: 3,
    });
  });
});

describe("mapSpeedBaselineOutcomeToReport naming what it could not set up", () => {
  it.each([
    {
      failure: {
        kind: "baseline-unchecked-out",
        command: { kind: "exited", status: 7, output: "boom" },
      },
      named: /^[^\n]*\b7\b[^\n]*\bboom$/u,
    },
    {
      failure: { kind: "target-uncopied", command: { kind: "exited", status: 7, output: "boom" } },
      named: /^[^\n]*\b7\b[^\n]*\bboom$/u,
    },
    {
      failure: {
        kind: "target-tree-unread",
        command: { kind: "exited", status: 7, output: "boom" },
      },
      named: /^[^\n]*\b7\b[^\n]*\bboom$/u,
    },
    {
      failure: {
        kind: "target-tree-unwritten",
        command: { kind: "exited", status: 7, output: "boom" },
      },
      named: /^[^\n]*\b7\b[^\n]*\bboom$/u,
    },
    {
      failure: {
        kind: "hone-dependencies-uninstalled",
        command: { kind: "exited", status: 7, output: "boom" },
      },
      named: /^[^\n]*\b7\b[^\n]*\bboom$/u,
    },
    {
      failure: { kind: "hone-unpacked", command: { kind: "exited", status: 7, output: "boom" } },
      named: /^[^\n]*\b7\b[^\n]*\bboom$/u,
    },
    {
      failure: {
        kind: "hone-uninstalled",
        command: { kind: "unlaunched", detail: "spawn ENOENT" },
      },
      named: /^[^\n]*\bspawn ENOENT$/u,
    },
    {
      failure: { kind: "baseline-unresolved", path: "/work/gone" },
      named: /^[^\n]*\/work\/gone\b/u,
    },
    {
      failure: { kind: "target-copy-unresolved", path: "/work/gone" },
      named: /^[^\n]*\/work\/gone\b/u,
    },
    {
      failure: { kind: "tarball-unresolved", path: "/work/gone" },
      named: /^[^\n]*\/work\/gone\b/u,
    },
    {
      failure: { kind: "installed-command-unresolved", path: "/work/gone" },
      named: /^[^\n]*\/work\/gone\b/u,
    },
    {
      failure: { kind: "package-manifest-unresolved", detail: "EPERM" },
      named: /^[^\n]*\bEPERM$/u,
    },
    {
      failure: { kind: "lockfiles-unread", detail: "EPERM" },
      named: /^[^\n]*\bEPERM$/u,
    },
    {
      failure: { kind: "installed-manifest-unread", detail: "EPERM" },
      named: /^[^\n]*\bEPERM$/u,
    },
    {
      failure: { kind: "temporary-folder-unwritten", detail: "EPERM" },
      named: /^[^\n]*\bEPERM$/u,
    },
    {
      failure: { kind: "tarball-unnamed", output: "nothing packed\n" },
      named: /^[^\n]*\bnothing packed\n?$/u,
    },
    {
      failure: { kind: "installed-command-unnamed", manifest: "/work/package.json" },
      named: /^[^\n]*\/work\/package\.json\b/u,
    },
    {
      failure: {
        kind: "sample-settings-refused",
        path: "/work/settings.json",
        fault: { kind: "rule-set-name-collision", name: "acme", other: "Acme" },
      },
      named: /\/work\/settings\.json\b.*\bacme\b.*\bAcme\b/u,
    },
    {
      failure: { kind: "lockfile-missing" },
      named: /^[^\n]*\bpnpm-lock\.yaml\b[^\n]*\bbun\.lock\b[^\n]*\bbun\.lockb\b/u,
    },
  ] as const)("names what $failure.kind holds", ({ failure, named }) => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: { side: "head", failure },
      leftovers: [],
    };

    const text = mapPreparationFailureToText({ failure });
    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(text).toMatch(named);
    expect(report).toEqual({ out: "", error: expect.stringContaining(text), exitCode: 3 });
  });

  it("says something different for each step that ran a command", () => {
    const command = { kind: "exited", status: 7, output: "boom" } as const;

    const baselineUncheckedOut = mapPreparationFailureToText({
      failure: {
        kind: "baseline-unchecked-out",
        command,
      },
    });
    const targetUncopied = mapPreparationFailureToText({
      failure: { kind: "target-uncopied", command },
    });
    const targetTreeUnread = mapPreparationFailureToText({
      failure: {
        kind: "target-tree-unread",
        command,
      },
    });
    const targetTreeUnwritten = mapPreparationFailureToText({
      failure: {
        kind: "target-tree-unwritten",
        command,
      },
    });
    const honeDependenciesUninstalled = mapPreparationFailureToText({
      failure: {
        kind: "hone-dependencies-uninstalled",
        command,
      },
    });
    const honeUnpacked = mapPreparationFailureToText({
      failure: { kind: "hone-unpacked", command },
    });
    const honeUninstalled = mapPreparationFailureToText({
      failure: { kind: "hone-uninstalled", command },
    });

    const texts = [
      baselineUncheckedOut,
      targetUncopied,
      targetTreeUnread,
      targetTreeUnwritten,
      honeDependenciesUninstalled,
      honeUnpacked,
      honeUninstalled,
    ];
    const distinct = new Set(texts);

    expect([...distinct]).toEqual(texts);
  });

  it("says something different for each folder or file it could not resolve", () => {
    const path = "/work/gone";

    const baselineUnresolved = mapPreparationFailureToText({
      failure: { kind: "baseline-unresolved", path },
    });
    const targetCopyUnresolved = mapPreparationFailureToText({
      failure: { kind: "target-copy-unresolved", path },
    });
    const tarballUnresolved = mapPreparationFailureToText({
      failure: { kind: "tarball-unresolved", path },
    });
    const installedCommandUnresolved = mapPreparationFailureToText({
      failure: { kind: "installed-command-unresolved", path },
    });

    const texts = [
      baselineUnresolved,
      targetCopyUnresolved,
      tarballUnresolved,
      installedCommandUnresolved,
    ];
    const distinct = new Set(texts);

    expect([...distinct]).toEqual(texts);
  });

  it("says something different for each read or write that failed", () => {
    const detail = "EPERM";

    const packageManifestUnresolved = mapPreparationFailureToText({
      failure: { kind: "package-manifest-unresolved", detail },
    });
    const lockfilesUnread = mapPreparationFailureToText({
      failure: { kind: "lockfiles-unread", detail },
    });
    const installedManifestUnread = mapPreparationFailureToText({
      failure: { kind: "installed-manifest-unread", detail },
    });
    const temporaryFolderUnwritten = mapPreparationFailureToText({
      failure: { kind: "temporary-folder-unwritten", detail },
    });
    const targetIndexDirectoryUncreatable = mapPreparationFailureToText({
      failure: { kind: "target-index-directory-uncreatable", detail },
    });

    const texts = [
      packageManifestUnresolved,
      lockfilesUnread,
      installedManifestUnread,
      temporaryFolderUnwritten,
      targetIndexDirectoryUncreatable,
    ];
    const distinct = new Set(texts);

    expect([...distinct]).toEqual(texts);
  });

  it("tells sample settings it could not read apart from ones it could not write", () => {
    const path = "/work/settings.json";

    const unread = mapPreparationFailureToText({
      failure: { kind: "sample-settings-unread", path, detail: "EPERM" },
    });
    const unwritten = mapPreparationFailureToText({
      failure: { kind: "sample-settings-unwritten", path, detail: "EPERM" },
    });

    expect(unread).not.toEqual(unwritten);
  });

  it("names the folder and the command of each removal that was left undone", () => {
    const folder = createAbsoluteRoot("/work/left");
    assert(folder.outcome === "ok");
    const command = { kind: "exited", status: 7, output: "boom" } as const;
    const leftovers = [
      { kind: "baseline-unremoved", directory: folder.value, command },
      { kind: "target-copy-unremoved", directory: folder.value, command },
    ] as const;

    const [baseline, copy] = [
      mapPreparationFailureToText({ failure: leftovers[0] }),
      mapPreparationFailureToText({ failure: leftovers[1] }),
    ];
    const report = mapSpeedBaselineOutcomeToReport({
      outcome: {
        kind: "unprepared",
        refusal: { side: "head", failure: { kind: "lockfile-missing" } },
        leftovers,
      },
    });

    expect(baseline).toMatch(/\/work\/left\b.*\b7\b.*\bboom$/u);
    expect(copy).toMatch(/\/work\/left\b.*\b7\b.*\bboom$/u);
    expect(baseline).not.toEqual(copy);
    expect(report.error).toMatch(/^(?:speed-baseline: .+\n){3}$/u);
    expect(report.error).toContain(baseline);
    expect(report.error).toContain(copy);
  });
});

describe("mapSpeedBaselineOutcomeToReport naming the checks that failed", () => {
  it("names each side that exited with its own status", () => {
    const repo = createAbsoluteRoot("/work/large-repo");
    assert(repo.outcome === "ok");

    const report = mapSpeedBaselineOutcomeToReport({
      outcome: {
        kind: "check-failed",
        repo: repo.value,
        runs: {
          baseline: { outcome: "failed", error: { kind: "check-exited", status: 2, output: "a" } },
          head: { outcome: "failed", error: { kind: "check-exited", status: 3, output: "b" } },
        },
        leftovers: [],
      },
    });

    expect(report.error).toEqual(
      expect.stringMatching(
        /^speed-baseline: [^\n]*\bhead\b[^\n]*\/work\/large-repo\b[^\n]*\b3\b[^\n]*\bb\nspeed-baseline: [^\n]*\bbaseline\b[^\n]*\/work\/large-repo\b[^\n]*\b2\b[^\n]*\ba\n$/u,
      ),
    );
  });

  it("names one failure when both sides failed to start", () => {
    const repo = createAbsoluteRoot("/work/large-repo");
    assert(repo.outcome === "ok");

    const report = mapSpeedBaselineOutcomeToReport({
      outcome: {
        kind: "check-failed",
        repo: repo.value,
        runs: {
          baseline: { outcome: "failed", error: { kind: "check-unlaunched", detail: "first" } },
          head: { outcome: "failed", error: { kind: "check-unlaunched", detail: "second" } },
        },
        leftovers: [],
      },
    });

    expect(report.error).toEqual(
      expect.stringMatching(/^speed-baseline: [^\n]*\/work\/large-repo\b[^\n]*\bfirst\n$/u),
    );
  });

  it("says something different for a check that did not start than for one that printed no CPU time", () => {
    const uncounted = { kind: "uncounted", side: "head", leftovers: [] } as const;

    const unlaunched = mapSpeedBaselineOutcomeToReport({
      outcome: { ...uncounted, failure: { kind: "check-unlaunched", detail: "" } },
    });
    const untimed = mapSpeedBaselineOutcomeToReport({
      outcome: { ...uncounted, failure: { kind: "cpu-time-missing" } },
    });

    expect(unlaunched.error).not.toEqual(untimed.error);
  });
});
