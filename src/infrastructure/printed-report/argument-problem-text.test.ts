import { describe, expect, it } from "vitest";

import {
  FORFEITURE_OPTION,
  LEAVE_OPTION,
  REPO_OPTION,
  REPORT_OUTPUT_OPTION,
} from "../command-line/arguments/command-line.ts";
import { mapArgumentProblemToText } from "./argument-problem-text.ts";

describe("mapArgumentProblemToText", () => {
  it.each([
    {
      problem: { kind: "command-missing" },
      text: /^hone\b.*\bcheck\b.*\bproject\b.*\brecord-debt\b.*\bprune-debt\b.*\bauthorise\b.*\bexplain\b.*\bsplit-records\b.*\bupgrade\b.*\bhone --help\b/u,
    },
    {
      problem: { kind: "command-unknown", given: "lint" },
      text: /^hone\b.*"lint".*\bcheck\b.*\bproject\b.*\brecord-debt\b.*\bprune-debt\b.*\bauthorise\b.*\bexplain\b.*\bsplit-records\b.*\bupgrade\b.*\bhone --help\b/u,
    },
    {
      problem: { kind: "argument-unexpected", subcommand: "check", given: "src" },
      text: /^hone check\b.*"src".*--repo <dir>.*\bhone check --help\b/u,
    },
    {
      problem: { kind: "flag-extra", flag: "--version", given: "extra" },
      text: /^hone --version\b.*"extra".*\bhone --help\b/u,
    },
    {
      problem: { kind: "argument-unexpected", subcommand: "project", given: "src" },
      text: /^hone project\b.*"src".*--repo <dir>.*\bhone project --help\b/u,
    },
    {
      problem: { kind: "argument-unexpected", subcommand: "explain", given: "src" },
      text: /^hone explain\b.*"src".*--name <name>.*\bhone explain --help\b/u,
    },
    {
      problem: { kind: "option-unknown", subcommand: "project", given: "--base-revision" },
      text: /^hone project\b.*"--base-revision".*\bhone project --help\b/u,
    },
    {
      problem: { kind: "option-joined", option: REPO_OPTION, given: "--repo=src" },
      text: /--repo\b.*--repo <dir>.*"--repo=src"/u,
    },
    {
      problem: { kind: "value-missing", option: REPO_OPTION },
      text: /^--repo\b.*--repo <dir>/u,
    },
    {
      problem: { kind: "option-repeated", option: FORFEITURE_OPTION },
      text: /^--forfeiture\b./u,
    },
    {
      problem: {
        kind: "option-required",
        subcommand: "explain",
        option: {
          takes: "value",
          name: "--name",
          value: "<name>",
          need: "required",
          occurrence: "once",
          summary: "a summary of the option",
        },
      },
      text: /^hone explain\b.*--name <name>.*\ba summary of the option$/u,
    },
  ] as const)("words $problem.kind for the person who typed the command", ({ problem, text }) => {
    const worded = mapArgumentProblemToText({ problem });

    expect(worded).toMatch(text);
  });
});

describe("mapArgumentProblemToText for values and the repository folder", () => {
  it.each([
    {
      problem: {
        kind: "choice-invalid",
        option: REPORT_OUTPUT_OPTION,
        choices: ["full", "failures-only", "counts", "verdict-only"],
        given: "summary",
      },
      text: /^--report-output\b.*\bfull\b.*\bfailures-only\b.*\bcounts\b.*\bverdict-only\b.*"summary"/u,
    },
    {
      problem: { kind: "repo-unresolvable", given: "src" },
      text: /^--repo src\b./u,
    },
    {
      problem: { kind: "path-invalid", option: LEAVE_OPTION, given: "src/*.ts" },
      text: /^--leave\b.*--repo\b.*"src\/\*\.ts"/u,
    },
    {
      problem: { kind: "file-invalid", given: "../outside.ts" },
      text: /^hone authorise\b.*\bone file\b.*--file\b.*"\.\.\/outside\.ts"/u,
    },
    {
      problem: { kind: "answers-unowned", given: "Acme/loop-keyword" },
      text: /^hone authorise\b.*--answers\b.*"Acme\/loop-keyword"/u,
    },
  ] as const)("words $problem.kind for the person who typed the command", ({ problem, text }) => {
    const worded = mapArgumentProblemToText({ problem });

    expect(worded).toMatch(text);
  });
});

describe("mapArgumentProblemToText for options given together or out of place", () => {
  it.each([
    { problem: { kind: "target-with-base-revision" }, text: /--target\b.*--base-revision\b/u },
    { problem: { kind: "pre-push-with-base-revision" }, text: /--pre-push\b.*--base-revision\b/u },
    { problem: { kind: "pre-push-outside-hook" }, text: /\bhone check --pre-push\b/u },
    {
      problem: { kind: "whys-unpaired" },
      text: /^hone authorise\b.*--why\b.*--because\b.*--evidence\b/u,
    },
  ] as const)("names the options in $problem.kind", ({ problem, text }) => {
    const worded = mapArgumentProblemToText({ problem });

    expect(worded).toMatch(text);
  });
});
