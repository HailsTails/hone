import { describe, expect, it } from "vitest";

import { REPO_OPTION } from "../../src/infrastructure/command-line/arguments/command-line.ts";
import { createPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createCommandLineArgumentsPort } from "./command-line-adapter.ts";

const USAGE =
  "usage: corepack pnpm run speed-baseline --repo <dir> --base-revision <revision> --baseline-revision <revision> --sample-settings <path> (--calibrate | --cold-cpu-allowance <percent> --cold-wall-allowance <percent> --warm-cpu-allowance <percent> --warm-wall-allowance <percent>)\n";

describe("createCommandLineArgumentsPort read", () => {
  it("reads the target as an absolute path, the baseline revision and each measure's allowance when comparing", () => {
    const commandLine = createCommandLineArgumentsPort({
      arguments: [
        "--repo",
        "large-repo",
        "--base-revision",
        "a4af1c897",
        "--baseline-revision",
        "4b825dc6",
        "--sample-settings",
        "delivery/speed-baseline/oxlint-sample-settings.json",
        "--cold-cpu-allowance",
        "8",
        "--cold-wall-allowance",
        "7",
        "--warm-cpu-allowance",
        "6",
        "--warm-wall-allowance",
        "6.5",
      ],
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const read = commandLine.read();

    expect(read).toEqual({
      outcome: "ok",
      value: {
        repo: "/work/large-repo",
        targetBaseRevision: "a4af1c897",
        baselineRevision: "4b825dc6",
        sampleSettings: "delivery/speed-baseline/oxlint-sample-settings.json",
        measurement: {
          mode: "compare",
          allowancePercents: { coldCpu: 8, coldWall: 7, warmCpu: 6, warmWall: 6.5 },
        },
      },
    });
  });

  it("reads the calibration mode, which takes no allowance", () => {
    const commandLine = createCommandLineArgumentsPort({
      arguments: [
        "--base-revision",
        "HEAD~1",
        "--calibrate",
        "--baseline-revision",
        "origin/main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--repo",
        "/work/large-repo",
      ],
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const read = commandLine.read();

    expect(read).toEqual({
      outcome: "ok",
      value: {
        repo: "/work/large-repo",
        targetBaseRevision: "HEAD~1",
        baselineRevision: "origin/main",
        sampleSettings: "delivery/speed-baseline/sample-settings.json",
        measurement: { mode: "calibrate" },
      },
    });
  });

  it.each([
    {
      case: "a missing target",
      commandLine: [
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--calibrate",
      ],
    },
    {
      case: "a missing baseline revision",
      commandLine: ["--repo", "/work/large-repo", "--base-revision", "HEAD", "--calibrate"],
    },
    {
      case: "a missing revision value",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--base-revision",
        "--calibrate",
      ],
    },
    {
      case: "missing sample settings",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--calibrate",
      ],
    },
    {
      case: "sample settings outside the Hone checkout",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "../sample-settings.json",
        "--calibrate",
      ],
    },
    {
      case: "an option read as the sample settings",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "--calibrate",
      ],
    },
    {
      case: "a repeated target revision",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--base-revision",
        "HEAD",
        "--base-revision",
        "HEAD~1",
        "--calibrate",
      ],
    },
    {
      case: "a repeated baseline revision",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--baseline-revision",
        "v2.0.0",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--calibrate",
      ],
    },
    {
      case: "a comparison missing one measure's allowance",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--cold-cpu-allowance",
        "8",
        "--cold-wall-allowance",
        "7",
        "--warm-cpu-allowance",
        "6",
      ],
    },
    {
      case: "an allowance that is not a positive number",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--cold-cpu-allowance",
        "eight",
        "--cold-wall-allowance",
        "7",
        "--warm-cpu-allowance",
        "6",
        "--warm-wall-allowance",
        "6",
      ],
    },
    {
      case: "an allowance of zero",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--cold-cpu-allowance",
        "0",
        "--cold-wall-allowance",
        "7",
        "--warm-cpu-allowance",
        "6",
        "--warm-wall-allowance",
        "6",
      ],
    },
    {
      case: "a negative allowance",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--cold-cpu-allowance",
        "-1",
        "--cold-wall-allowance",
        "7",
        "--warm-cpu-allowance",
        "6",
        "--warm-wall-allowance",
        "6",
      ],
    },
    {
      case: "a repeated allowance",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--cold-cpu-allowance",
        "8",
        "--cold-cpu-allowance",
        "9",
        "--cold-wall-allowance",
        "7",
        "--warm-cpu-allowance",
        "6",
        "--warm-wall-allowance",
        "6",
      ],
    },
    {
      case: "an allowance given with the calibration",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--calibrate",
        "--cold-cpu-allowance",
        "8",
      ],
    },
    {
      case: "one allowance for every measure",
      commandLine: [
        "--repo",
        "/work/large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--allowance-percent",
        "10",
      ],
    },
    {
      case: "a positional argument",
      commandLine: [
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--calibrate",
        "/work/large-repo",
      ],
    },
  ])("refuses $case as usage, with the usage line", ({ commandLine }) => {
    const port = createCommandLineArgumentsPort({
      arguments: commandLine,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const read = port.read();

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "usage-refused",
        problem: { kind: "options-unparsed", parserText: expect.any(String) },
        usage: USAGE,
      },
    });
  });

  it("refuses a joined repo value the way Hone's own commands do", () => {
    const commandLine = createCommandLineArgumentsPort({
      arguments: ["--repo=/work/large-repo"],
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/work" }),
    });

    const read = commandLine.read();

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "usage-refused",
        problem: { kind: "option-joined", option: REPO_OPTION, given: "--repo=/work/large-repo" },
        usage: USAGE,
      },
    });
  });

  it("refuses a target that resolves to no absolute path", () => {
    const commandLine = createCommandLineArgumentsPort({
      arguments: [
        "--repo",
        "large-repo",
        "--base-revision",
        "HEAD",
        "--baseline-revision",
        "main",
        "--sample-settings",
        "delivery/speed-baseline/sample-settings.json",
        "--calibrate",
      ],
      path: createPathPort({ flavour: "posix", workingDirectory: () => "relative-folder" }),
    });

    const read = commandLine.read();

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "usage-refused",
        problem: { kind: "repo-unresolvable", given: "large-repo" },
        usage: USAGE,
      },
    });
  });
});
