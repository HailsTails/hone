import { describe, expect, it } from "vitest";

import { mapArgumentProblemToText, argumentsInvalid } from "./argument-problem.ts";
import {
  FORFEITURE_OPTION,
  LEAVE_OPTION,
  REPO_OPTION,
  REPORT_OUTPUT_OPTION,
} from "./command-line.ts";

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

  it("words each problem apart from another that carries the same data", () => {
    const missingCommand = mapArgumentProblemToText({ problem: { kind: "command-missing" } });
    const unknownCommand = mapArgumentProblemToText({
      problem: { kind: "command-unknown", given: "lint" },
    });
    const unexpected = mapArgumentProblemToText({
      problem: { kind: "argument-unexpected", subcommand: "project", given: "src" },
    });
    const unknownOption = mapArgumentProblemToText({
      problem: { kind: "option-unknown", subcommand: "project", given: "src" },
    });
    const valueMissing = mapArgumentProblemToText({
      problem: { kind: "value-missing", option: REPO_OPTION },
    });
    const repeated = mapArgumentProblemToText({
      problem: { kind: "option-repeated", option: REPO_OPTION },
    });

    const texts = [
      missingCommand,
      unknownCommand,
      unexpected,
      unknownOption,
      valueMissing,
      repeated,
    ];
    const distinct = new Set(texts);

    expect([...distinct]).toEqual(texts);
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
  ] as const)("words $problem.kind for the person who typed the command", ({ problem, text }) => {
    const worded = mapArgumentProblemToText({ problem });

    expect(worded).toMatch(text);
  });
});

describe("argumentsInvalid", () => {
  it("carries the worded problem as the detail of an arguments-invalid load failure", () => {
    const invalid = argumentsInvalid({ problem: { kind: "command-missing" } });

    expect(invalid).toEqual({
      outcome: "failed",
      error: {
        kind: "arguments-invalid",
        detail: expect.stringMatching(
          /^hone\b.*\bcheck\b.*\bproject\b.*\brecord-debt\b.*\bprune-debt\b.*\bauthorise\b.*\bexplain\b.*\bsplit-records\b.*\bupgrade\b.*\bhone --help\b/u,
        ),
      },
    });
  });
});
