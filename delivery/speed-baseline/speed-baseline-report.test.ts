import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../src/domain/repository/absolute-path.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { REPO_OPTION } from "../../src/infrastructure/command-line/arguments/command-line.ts";
import type { SpeedBaselineOutcome } from "./speed-baseline-outcome.ts";
import { mapSpeedBaselineOutcomeToReport } from "./speed-baseline-report.ts";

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
      out:
        "speed-baseline: cold CPU: pass, baseline median 40000 ms, head median 40000 ms, ratio 1.000 (0.0% over the baseline), allowance 5%\n" +
        "speed-baseline: cold wall: pass, baseline median 30000 ms, head median 30000 ms, ratio 1.000 (0.0% over the baseline), allowance 5%\n" +
        "speed-baseline: warm CPU: pass, baseline median 30000 ms, head median 30000 ms, ratio 1.000 (0.0% over the baseline), allowance 5%\n" +
        "speed-baseline: warm wall: pass, baseline median 25000 ms, head median 25000 ms, ratio 1.000 (0.0% over the baseline), allowance 5%\n" +
        "speed-baseline: pass\n" +
        "speed-baseline: set-up per sample: median 21.0 s over 3 samples\n" +
        "speed-baseline: Oxlint launches per check: baseline 23, head 21\n",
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
      out:
        "speed-baseline: cold CPU: fail, baseline median 40000 ms, head median 48000 ms, ratio 1.200 (+20.0% over the baseline), allowance 5%\n" +
        "speed-baseline: fail\n" +
        "speed-baseline: set-up per sample: median 20.0 s over 1 samples\n" +
        "speed-baseline: Oxlint launches per check: baseline 23, head 21\n",
      error: "speed-baseline: /work/copy could not be removed: EBUSY\n",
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
      out: expect.stringContaining("Oxlint launches per check: not applicable"),
      error: "",
      exitCode: 0,
    });
  });

  it.each([
    {
      name: "a reserved name",
      fault: { kind: "reserved-rule-set-name", name: "hone" },
      line: /oxlint-sample-settings\.json[\s\S]*reserved rule set hone/,
    },
    {
      name: "a refused setting",
      fault: { kind: "malformed", faults: [{ kind: "layer-named-twice", layer: "billing-core" }] },
      line: /oxlint-sample-settings\.json[\s\S]*billing-core/,
    },
    {
      name: "text that is not JSON",
      fault: { kind: "parser-text", parser: "json", text: "stray comma at 41" },
      line: /oxlint-sample-settings\.json[\s\S]*stray comma at 41/,
    },
  ] as const)(
    "names the head's sample settings refused for $name, and exits 3",
    ({ fault, line }) => {
      const outcome: SpeedBaselineOutcome = {
        kind: "unprepared",
        refusal: {
          side: "head",
          failure: {
            kind: "sample-settings-refused",
            path: "/work/hone/delivery/speed-baseline/oxlint-sample-settings.json",
            fault,
          },
        },
        leftovers: [],
      };

      const report = mapSpeedBaselineOutcomeToReport({ outcome });

      expect(report).toEqual({ out: "", error: expect.stringMatching(line), exitCode: 3 });
    },
  );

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
      error:
        "speed-baseline: the target was not set up: the target's temporary index directory could not be created: temporary root unavailable\n",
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
      error: expect.stringMatching(/\b1\b[^\n]*\bhook refused\b[\s\S]*\/work\/hone\/baseline\b/u),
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
      out:
        "speed-baseline calibration: warm wall spread 3.2% (widest pair 7.5%), allowance 4%\n" +
        "speed-baseline: set-up per sample: median 20.0 s over 1 samples\n" +
        "speed-baseline: Oxlint launches per check: baseline 23, head 21\n",
      error: "",
      exitCode: 0,
    });
  });

  it.each([
    {
      case: "options the parser refused",
      problem: { kind: "options-unparsed", parserText: "Unknown option '--pairs'" },
      words: /^Unknown option '--pairs'\nusage: speed-baseline --repo <dir>\n$/u,
    },
    {
      case: "a joined option",
      problem: {
        kind: "option-joined",
        option: REPO_OPTION,
        given: "--repo=/work/large-repo",
      },
      words:
        /\B--repo\b[^\n]*"--repo=\/work\/large-repo"[^\n]*\nusage: speed-baseline --repo <dir>\n$/u,
    },
    {
      case: "a target that resolves to no absolute path",
      problem: { kind: "repo-unresolvable", given: "large-repo" },
      words: /\blarge-repo\b[^\n]*\nusage: speed-baseline --repo <dir>\n$/u,
    },
  ] as const)(
    "prints the usage and exits 2 when the command line is refused for $case",
    ({ problem, words }) => {
      const outcome: SpeedBaselineOutcome = {
        kind: "usage-refused",
        refusal: { kind: "usage-refused", problem, usage: "usage: speed-baseline --repo <dir>\n" },
      };

      const report = mapSpeedBaselineOutcomeToReport({ outcome });

      expect(report).toEqual({ out: "", error: expect.stringMatching(words), exitCode: 2 });
    },
  );

  it("names the variable that named no pnpm when Hone's dependencies could not be installed", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "head",
        failure: {
          kind: "hone-dependencies-uninstalled",
          command: { kind: "pnpm-unnamed", variable: "npm_execpath" },
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error: expect.stringMatching(/\bhead\b[^\n]*\bnpm_execpath\b[^\n]*\n$/u),
      exitCode: 3,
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
      error:
        "speed-baseline: the head was not set up: the target locks with package-lock.json; Hone installs with pnpm-lock.yaml, bun.lock, or bun.lockb\n",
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
      error:
        "speed-baseline: the head was not set up: Hone resolved to /work/large-repo/node_modules/@hailstails/hone/package.json from the sample, but to /work/hone-speed-head/node_modules/@hailstails/hone/package.json from the side's install /work/hone-speed-head\n",
      exitCode: 3,
    });
  });

  it("prints Node's words when a sample's Hone cannot be resolved, and exits 3", () => {
    const outcome: SpeedBaselineOutcome = {
      kind: "unprepared",
      refusal: {
        side: "baseline",
        failure: {
          kind: "package-manifest-unresolved",
          detail: {
            kind: "parser-text",
            parser: "node",
            text: "Cannot find package '@hailstails/hone'",
          },
        },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error:
        "speed-baseline: the baseline was not set up: Hone could not be resolved from the sample: Cannot find package '@hailstails/hone'\n",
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
      error:
        "speed-baseline: the baseline was not set up: Hone could not be installed into the target's copy: exited 1: error: not in the cache\n",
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
      error:
        "speed-baseline: the head was not set up: the side's hone record-debt failed on its install: exited 2: load failure\n",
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
      error:
        "speed-baseline: the baseline was not set up: the head's sample settings /work/hone/delivery/speed-baseline/sample-settings.json could not be read: ENOENT\n",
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
      error:
        "speed-baseline: the head was not set up: the sample settings could not be written to /work/install/hone.config.json: EACCES\n",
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
      error: "speed-baseline: the head could not check /work/large-repo: exited 2: crash\n",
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
      error:
        "speed-baseline: the baseline could not check /work/large-repo: exited 2: old records\nthe baseline fails on the sample where the head passes\n",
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
      error: "speed-baseline: both sides failed to check /work/large-repo: exited 2: no config\n",
      exitCode: 3,
    });
  });

  it("names each side's failure, and exits 3, when they failed differently", () => {
    const roots = everyOk({ entries: ["/work/large-repo"] as const, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [targetRoot] = roots.value;

    const outcome: SpeedBaselineOutcome = {
      kind: "check-failed",
      repo: targetRoot,
      runs: {
        baseline: { outcome: "failed", error: { kind: "cpu-time-missing" } },
        head: { outcome: "failed", error: { kind: "check-exited", status: 2, output: "crash" } },
      },
      leftovers: [],
    };

    const report = mapSpeedBaselineOutcomeToReport({ outcome });

    expect(report).toEqual({
      out: "",
      error:
        "speed-baseline: the head could not check /work/large-repo: exited 2: crash\nspeed-baseline: the baseline could not check /work/large-repo: printed no CPU time\n",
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
      error:
        "speed-baseline: the head check could not read its Oxlint launches at /t/oxlint-launches: ENOENT while its Oxlint launches were counted\n" +
        "speed-baseline: /work/count could not be removed: EBUSY\n",
      exitCode: 3,
    });
  });
});
