import { describe, expect, it } from "vitest";

import {
  REPORT_OUTPUTS,
  VERSION_TWO_REPORT_OUTPUTS,
} from "../../../domain/settings/report-output.ts";
import { type ArgumentProblem, argumentProblemText } from "./argument-problem.ts";
import {
  parseAuthoriseArguments,
  parseCheckArguments,
  parseInvocation,
  parseExplainArguments,
  parseProjectArguments,
  parsePruneDebtArguments,
  parseRecordDebtArguments,
  parseSplitRecordsArguments,
  parseUpgradeArguments,
} from "./command-arguments.ts";
import {
  ADOPTION_BASE_REVISION_OPTION,
  FORFEITURE_OPTION,
  JSON_OPTION,
  LEAVE_OPTION,
  NAME_OPTION,
  REPO_OPTION,
  REPOINT_OPTION,
  REPORT_OUTPUT_OPTION,
  VERSION_ONE_REPO_OPTION,
} from "./command-line.ts";

const invalid = (request: { readonly detail: string }) => ({
  outcome: "failed",
  error: { kind: "arguments-invalid", detail: request.detail },
});

describe("parseInvocation", () => {
  it.each([
    {
      given: ["check", "--repo", "/work/repo"],
      expected: { kind: "run", subcommand: "check", arguments: ["--repo", "/work/repo"] },
    },
    {
      given: ["project", "--repo", "/work/repo"],
      expected: { kind: "run", subcommand: "project", arguments: ["--repo", "/work/repo"] },
    },
    {
      given: ["record-debt", "--repo", "."],
      expected: { kind: "run", subcommand: "record-debt", arguments: ["--repo", "."] },
    },
    {
      given: ["split-records", "--repo", "."],
      expected: { kind: "run", subcommand: "split-records", arguments: ["--repo", "."] },
    },
    {
      given: ["record-debt", "--leave", "src/a.ts", "-h"],
      expected: { kind: "help", topic: "record-debt" },
    },
    { given: ["--help"], expected: { kind: "help", topic: "tool" } },
    { given: ["-h"], expected: { kind: "help", topic: "tool" } },
    { given: ["--version"], expected: { kind: "version" } },
    { given: ["check", "--help"], expected: { kind: "help", topic: "check" } },
    {
      given: ["project", "--repo", "/work/repo", "-h"],
      expected: { kind: "help", topic: "project" },
    },
    { given: ["--help", "check"], expected: { kind: "help", topic: "check" } },
    { given: ["check", "--", "--help"], expected: { kind: "help", topic: "check" } },
    {
      given: ["check", "--repo", "/work/repo", "--", "-h"],
      expected: { kind: "help", topic: "check" },
    },
    {
      given: ["authorise", "--repoint", "--help"],
      expected: { kind: "help", topic: "authorise" },
    },
  ])("reads $given", ({ given, expected }) => {
    const parsed = parseInvocation({ arguments: given });

    expect(parsed).toEqual({ outcome: "ok", value: expected });
  });

  it.each([
    { given: [], problem: { kind: "command-missing" } },
    {
      given: ["lint", "--repo", "/work/repo"],
      problem: { kind: "command-unknown", given: "lint" },
    },
    {
      given: ["--repo", "/work/repo", "check"],
      problem: { kind: "command-unknown", given: "--repo" },
    },
    {
      given: ["--version", "extra"],
      problem: { kind: "flag-extra", flag: "--version", given: "extra" },
    },
    { given: ["--help", "lint"], problem: { kind: "flag-extra", flag: "--help", given: "lint" } },
  ] as const)("is arguments-invalid for $given", ({ given, problem }) => {
    const parsed = parseInvocation({ arguments: given });

    expect(parsed).toEqual(invalid({ detail: argumentProblemText({ problem }) }));
  });
});

describe("parseCheckArguments", () => {
  it.each([
    { given: ["--repo", "/work/repo"], expected: { repo: "/work/repo" } },
    {
      given: ["--base-revision", "origin/main", "--repo", "/work/repo"],
      expected: { repo: "/work/repo", baseRevision: "origin/main" },
    },
    {
      given: ["--repo", "/work/repo", "--target", "origin/main"],
      expected: { repo: "/work/repo", target: "origin/main" },
    },
    {
      given: ["--repo", "/work/repo", "--report-output", "counts"],
      expected: { repo: "/work/repo", reportOutput: "counts" },
    },
    {
      given: ["--repo", "/work/repo", "--forfeiture", "elsewhere"],
      expected: { repo: "/work/repo", forfeiture: "elsewhere" },
    },
    {
      given: ["--repo", "/work/repo", "--", "--base-revision", "origin/main"],
      expected: { repo: "/work/repo", baseRevision: "origin/main" },
    },
    { given: ["--", "--repo", "/work/repo"], expected: { repo: "/work/repo" } },
    { given: ["--repo", "/work/repo", "--"], expected: { repo: "/work/repo" } },
  ])("reads $given", ({ given, expected }) => {
    const parsed = parseCheckArguments({ arguments: given, reportOutputs: REPORT_OUTPUTS });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        baseRevision: undefined,
        reportOutput: undefined,
        forfeiture: undefined,
        ...expected,
      },
    });
  });
});

describe("parseCheckArguments over the version 2 report outputs", () => {
  it("reads actionable as the output to print", () => {
    const parsed = parseCheckArguments({
      arguments: ["--repo", "/work/repo", "--report-output", "actionable"],
      reportOutputs: VERSION_TWO_REPORT_OUTPUTS,
    });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        repo: "/work/repo",
        baseRevision: undefined,
        reportOutput: "actionable",
        forfeiture: undefined,
      },
    });
  });

  it("refuses failures-only, which version 2 does not know", () => {
    const parsed = parseCheckArguments({
      arguments: ["--repo", "/work/repo", "--report-output", "failures-only"],
      reportOutputs: VERSION_TWO_REPORT_OUTPUTS,
    });

    expect(parsed).toEqual(
      invalid({
        detail:
          '--report-output takes full, actionable, counts or verdict-only, not "failures-only"',
      }),
    );
  });
});

describe("parseCheckArguments refusing what it cannot read", () => {
  it.each([
    { given: ["--repo"], problem: { kind: "value-missing", option: REPO_OPTION } },
    {
      given: ["--repo", "--report-output", "full"],
      problem: { kind: "value-missing", option: REPO_OPTION },
    },
    {
      given: ["--repo", "/work/repo", "--fix"],
      problem: { kind: "option-unknown", subcommand: "check", given: "--fix" },
    },
    {
      given: ["--repo", "/work/repo", "-x"],
      problem: { kind: "option-unknown", subcommand: "check", given: "-x" },
    },
    { given: ["--repo", "-h"], problem: { kind: "value-missing", option: REPO_OPTION } },
    {
      given: ["--repo", "/work/repo", "src"],
      problem: { kind: "argument-unexpected", subcommand: "check", given: "src" },
    },
    {
      given: ["--repo", "/work/repo", "--", "src"],
      problem: { kind: "argument-unexpected", subcommand: "check", given: "src" },
    },
    { given: ["--repo", "--"], problem: { kind: "value-missing", option: REPO_OPTION } },
    {
      given: ["--repo", "--", "/work/repo"],
      problem: { kind: "value-missing", option: REPO_OPTION },
    },
    {
      given: ["--repo=/work/repo"],
      problem: { kind: "option-joined", option: REPO_OPTION, given: "--repo=/work/repo" },
    },
    {
      given: ["--repo", "/a", "--repo", "/b"],
      problem: { kind: "option-repeated", option: REPO_OPTION },
    },
    {
      given: ["--repo", "/work/repo", "--report-output", "summary"],
      problem: {
        kind: "choice-invalid",
        option: REPORT_OUTPUT_OPTION,
        choices: ["full", "failures-only", "counts", "verdict-only"],
        given: "summary",
      },
    },
    {
      given: ["--repo", "/work/repo", "--forfeiture", "reported"],
      problem: {
        kind: "choice-invalid",
        option: FORFEITURE_OPTION,
        choices: ["this-run", "elsewhere", "no-new-findings"],
        given: "reported",
      },
    },
  ] as const)("is arguments-invalid for $given", ({ given, problem }) => {
    const parsed = parseCheckArguments({ arguments: given, reportOutputs: REPORT_OUTPUTS });

    expect(parsed).toEqual(invalid({ detail: argumentProblemText({ problem }) }));
  });

  it.each([
    { given: ["--repo", "/work/repo", "--waived-clauses", "not-run"] },
    { given: ["--waived-clauses", "run", "--repo", "/work/repo"] },
  ])("names the removed --waived-clauses and what replaces it, given $given", ({ given }) => {
    const parsed = parseCheckArguments({ arguments: given, reportOutputs: REPORT_OUTPUTS });

    expect(parsed).toEqual(
      invalid({
        detail:
          'removed: "--waived-clauses"; in clauses, mark a clause "not-run" when its mechanism does not run, or "not-adopted" when its rule does not apply; see MIGRATING.md section 12',
      }),
    );
  });
});

describe("parseProjectArguments", () => {
  it.each([{ given: ["--repo", "/work/repo"] }, { given: ["--", "--repo", "/work/repo"] }])(
    "reads --repo from $given",
    ({ given }) => {
      const parsed = parseProjectArguments({ arguments: given });

      expect(parsed).toEqual({
        outcome: "ok",
        value: { repo: "/work/repo" },
      });
    },
  );

  it.each([
    {
      given: ["--repo", "/work/repo", "--base-revision", "main"],
      problem: { kind: "option-unknown", subcommand: "project", given: "--base-revision" },
    },
  ] as const)("is arguments-invalid for $given", ({ given, problem }) => {
    const parsed = parseProjectArguments({ arguments: given });

    expect(parsed).toEqual(invalid({ detail: argumentProblemText({ problem }) }));
  });
});

describe("parseExplainArguments", () => {
  it.each([
    {
      given: ["--repo", "/work/repo", "--name", "date-used-directly#clock-sources"],
      expected: { repo: "/work/repo", name: "date-used-directly#clock-sources", printed: "lines" },
    },
    {
      given: ["--json", "--repo", "/work/repo", "--name", "acme/does-one-job"],
      expected: { repo: "/work/repo", name: "acme/does-one-job", printed: "json" },
    },
  ])("reads --repo, --name and whether --json is given from $given", ({ given, expected }) => {
    const parsed = parseExplainArguments({ arguments: given });

    expect(parsed).toEqual({ outcome: "ok", value: expected });
  });

  it.each<{ readonly given: readonly string[]; readonly problem: ArgumentProblem }>([
    {
      given: ["--repo", "/work/repo"],
      problem: { kind: "option-required", subcommand: "explain", option: NAME_OPTION },
    },
    {
      given: ["--repo", "/work/repo", "--name", "a", "--json", "--json"],
      problem: { kind: "option-repeated", option: JSON_OPTION },
    },
    {
      given: ["--repo", "/work/repo", "date-used-directly"],
      problem: { kind: "argument-unexpected", subcommand: "explain", given: "date-used-directly" },
    },
  ])("is arguments-invalid for $given", ({ given, problem }) => {
    const parsed = parseExplainArguments({ arguments: given });

    expect(parsed).toEqual(invalid({ detail: argumentProblemText({ problem }) }));
  });
});

describe("parseSplitRecordsArguments", () => {
  it("reads --repo", () => {
    const parsed = parseSplitRecordsArguments({ arguments: ["--repo", "/work/repo"] });

    expect(parsed).toEqual({
      outcome: "ok",
      value: { repo: "/work/repo" },
    });
  });

  it.each([
    {
      given: ["--repo", "/work/repo", "--base-revision", "main"],
      problem: { kind: "option-unknown", subcommand: "split-records", given: "--base-revision" },
    },
  ] as const)("is arguments-invalid for $given", ({ given, problem }) => {
    const parsed = parseSplitRecordsArguments({ arguments: given });

    expect(parsed).toEqual(invalid({ detail: argumentProblemText({ problem }) }));
  });
});

describe("parseRecordDebtArguments", () => {
  it.each([
    { given: ["--repo", "/work/repo", "--base-revision", "HEAD"], leave: [] },
    {
      given: [
        "--base-revision",
        "HEAD",
        "--leave",
        "src/clock.ts",
        "--repo",
        "/work/repo",
        "--leave",
        "src/adapters",
      ],
      leave: ["src/clock.ts", "src/adapters"],
    },
    {
      given: ["--repo", "/work/repo", "--", "--base-revision", "HEAD", "--leave", "src/clock.ts"],
      leave: ["src/clock.ts"],
    },
  ])("reads $given, keeping each --leave path in the order given", ({ given, leave }) => {
    const parsed = parseRecordDebtArguments({ arguments: given });

    expect(parsed).toEqual({
      outcome: "ok",
      value: { repo: "/work/repo", baseRevision: "HEAD", leave },
    });
  });

  it.each([
    {
      given: ["--repo", "/a", "--base-revision", "HEAD", "--base-revision", "main"],
      problem: { kind: "option-repeated", option: ADOPTION_BASE_REVISION_OPTION },
    },
    {
      given: ["--repo", "/a", "--base-revision", "HEAD", "--leave"],
      problem: { kind: "value-missing", option: LEAVE_OPTION },
    },
    {
      given: ["--repo", "/a", "--base-revision", "HEAD", "--forfeiture", "elsewhere"],
      problem: { kind: "option-unknown", subcommand: "record-debt", given: "--forfeiture" },
    },
    {
      given: ["--repo", "/a", "--base-revision", "HEAD", "--leave", "src/*.ts"],
      problem: { kind: "path-invalid", option: LEAVE_OPTION, given: "src/*.ts" },
    },
    {
      given: ["--repo", "/a", "--base-revision", "HEAD", "--leave", "../shared"],
      problem: { kind: "path-invalid", option: LEAVE_OPTION, given: "../shared" },
    },
    {
      given: ["--repo", "/a", "--base-revision", "HEAD", "--leave", "src\\clock.ts"],
      problem: { kind: "path-invalid", option: LEAVE_OPTION, given: "src\\clock.ts" },
    },
  ] as const)("is arguments-invalid for $given", ({ given, problem }) => {
    const parsed = parseRecordDebtArguments({ arguments: given });

    expect(parsed).toEqual(invalid({ detail: argumentProblemText({ problem }) }));
  });

  it.each([
    {
      given: ["--repo", "/work/repo", "--target", "origin/main"],
      expected: { repo: "/work/repo", baseRevision: undefined, target: "origin/main", leave: [] },
    },
    {
      given: ["--repo", "/work/repo"],
      expected: { repo: "/work/repo", baseRevision: undefined, target: undefined, leave: [] },
    },
  ] as const)(
    "reads $given, leaving the base to the run when no option names one",
    ({ given, expected }) => {
      const parsed = parseRecordDebtArguments({ arguments: given });

      expect(parsed).toEqual({
        outcome: "ok",
        value: expected,
      });
    },
  );
});

describe("parsePruneDebtArguments", () => {
  it.each([
    {
      given: ["--repo", "/work/repo"],
      expected: { repo: "/work/repo", baseRevision: undefined, forfeiture: undefined },
    },
    {
      given: [
        "--forfeiture",
        "elsewhere",
        "--repo",
        "/work/repo",
        "--base-revision",
        "origin/main",
      ],
      expected: { repo: "/work/repo", baseRevision: "origin/main", forfeiture: "elsewhere" },
    },
    {
      given: ["--repo", "/work/repo", "--target", "origin/main"],
      expected: { repo: "/work/repo", target: "origin/main", forfeiture: undefined },
    },
  ] as const)("reads $given", ({ given, expected }) => {
    const parsed = parsePruneDebtArguments({ arguments: given });

    expect(parsed).toEqual({
      outcome: "ok",
      value: expected,
    });
  });

  it.each([
    {
      given: ["--repo", "/work/repo", "--forfeiture", "reported"],
      problem: {
        kind: "choice-invalid",
        option: FORFEITURE_OPTION,
        choices: ["this-run", "elsewhere", "no-new-findings"],
        given: "reported",
      },
    },
    {
      given: ["--repo", "/work/repo", "--leave", "src/clock.ts"],
      problem: { kind: "option-unknown", subcommand: "prune-debt", given: "--leave" },
    },
  ] as const)("is arguments-invalid for $given", ({ given, problem }) => {
    const parsed = parsePruneDebtArguments({ arguments: given });

    expect(parsed).toEqual(invalid({ detail: argumentProblemText({ problem }) }));
  });
});

describe("parseAuthoriseArguments", () => {
  it("reads --root-evidence beside --repo", () => {
    const parsed = parseAuthoriseArguments({
      arguments: ["--repo", "/work/repo", "--root-evidence", "src/a.ts:1 still holds today"],
    });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        repo: "/work/repo",
        values: new Map([
          ["--repo", ["/work/repo"]],
          ["--root-evidence", ["src/a.ts:1 still holds today"]],
        ]),
        intent: "add",
      },
    });
  });

  it("reads --repoint, which takes no value, as the intent to repoint before a value option", () => {
    const given = ["--repo", "/work/repo", "--repoint", "--owner", "capture 01a0b421"];

    const parsed = parseAuthoriseArguments({ arguments: given });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        repo: "/work/repo",
        values: new Map([
          ["--repo", ["/work/repo"]],
          ["--owner", ["capture 01a0b421"]],
        ]),
        intent: "repoint",
      },
    });
  });

  it("reads --repoint after the end of options marker", () => {
    const given = ["--repo", "/work/repo", "--", "--repoint"];

    const parsed = parseAuthoriseArguments({ arguments: given });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        repo: "/work/repo",
        values: new Map([["--repo", ["/work/repo"]]]),
        intent: "repoint",
      },
    });
  });

  it("refuses --repoint given twice", () => {
    const given = ["--repo", "/work/repo", "--repoint", "--repoint"];

    const parsed = parseAuthoriseArguments({ arguments: given });

    expect(parsed).toEqual(
      invalid({
        detail: argumentProblemText({
          problem: { kind: "option-repeated", option: REPOINT_OPTION },
        }),
      }),
    );
  });

  it("refuses --root-check, the version 1 name, as an unknown option", () => {
    const parsed = parseAuthoriseArguments({
      arguments: ["--repo", "/work/repo", "--root-check", "src/a.ts:1 still holds today"],
    });

    expect(parsed).toEqual(
      invalid({
        detail: argumentProblemText({
          problem: { kind: "option-unknown", subcommand: "authorise", given: "--root-check" },
        }),
      }),
    );
  });

  it("refuses --symptom, the version 1 name, as an unknown option", () => {
    const parsed = parseAuthoriseArguments({
      arguments: ["--repo", "/work/repo", "--symptom", "claimed-type"],
    });

    expect(parsed).toEqual(
      invalid({
        detail: argumentProblemText({
          problem: { kind: "option-unknown", subcommand: "authorise", given: "--symptom" },
        }),
      }),
    );
  });
});

describe("a command given no --repo", () => {
  it.each<{
    readonly subcommand: string;
    readonly parse: () => unknown;
    readonly command: unknown;
  }>([
    {
      subcommand: "check",
      parse: () => parseCheckArguments({ arguments: [], reportOutputs: REPORT_OUTPUTS }),
      command: {
        repo: ".",
        baseRevision: undefined,
        target: undefined,
        reportOutput: undefined,
        forfeiture: undefined,
      },
    },
    {
      subcommand: "project",
      parse: () => parseProjectArguments({ arguments: [] }),
      command: { repo: "." },
    },
    {
      subcommand: "explain",
      parse: () => parseExplainArguments({ arguments: ["--name", "date-used-directly"] }),
      command: { repo: ".", name: "date-used-directly", printed: "lines" },
    },
    {
      subcommand: "record-debt",
      parse: () => parseRecordDebtArguments({ arguments: ["--base-revision", "HEAD"] }),
      command: { repo: ".", baseRevision: "HEAD", target: undefined, leave: [] },
    },
    {
      subcommand: "prune-debt",
      parse: () => parsePruneDebtArguments({ arguments: ["--base-revision", "origin/main"] }),
      command: { repo: ".", baseRevision: "origin/main", target: undefined, forfeiture: undefined },
    },
    {
      subcommand: "authorise",
      parse: () => parseAuthoriseArguments({ arguments: [] }),
      command: { repo: ".", values: new Map(), intent: "add" },
    },
    {
      subcommand: "upgrade",
      parse: () => parseUpgradeArguments({ arguments: [] }),
      command: { repo: "." },
    },
    {
      subcommand: "split-records",
      parse: () => parseSplitRecordsArguments({ arguments: [] }),
      command: { repo: "." },
    },
  ])("takes the current folder for $subcommand", ({ parse, command }) => {
    const parsed = parse();

    expect(parsed).toEqual({ outcome: "ok", value: command });
  });
});

it("takes no-new-findings with any base revision for check and prune-debt, leaving the landing commit to the run", () => {
  const words = ["--repo", "/work/repo", "--forfeiture", "no-new-findings", "--base-revision"];

  const checking = parseCheckArguments({ arguments: [...words, "HEAD"], reportOutputs: [] });
  const pruning = parsePruneDebtArguments({ arguments: [...words, "HEAD"] });

  expect(checking).toEqual({
    outcome: "ok",
    value: {
      repo: "/work/repo",
      baseRevision: "HEAD",
      reportOutput: undefined,
      forfeiture: "no-new-findings",
    },
  });
  expect(pruning).toEqual({
    outcome: "ok",
    value: { repo: "/work/repo", baseRevision: "HEAD", forfeiture: "no-new-findings" },
  });
});

it("lets the pre-push check resolve its own revision and refuses an explicit base beside it", () => {
  const argumentsForHook = [
    "--repo",
    "/repo",
    "--pre-push",
    "upstream",
    "--forfeiture",
    "no-new-findings",
  ];

  const hook = parseCheckArguments({ arguments: argumentsForHook, reportOutputs: [] });
  const both = parseCheckArguments({
    arguments: [...argumentsForHook, "--base-revision", "origin/main"],
    reportOutputs: [],
  });

  expect(hook).toEqual({
    outcome: "ok",
    value: {
      repo: "/repo",
      prePushRemote: "upstream",
      baseRevision: undefined,
      reportOutput: undefined,
      forfeiture: "no-new-findings",
    },
  });
  expect(both).toMatchObject(
    invalid({
      detail: "Give --pre-push or --base-revision. The pre-push hook resolves its own base.",
    }),
  );
});

it("refuses --target beside --base-revision for every command that takes a base", () => {
  const given = ["--repo", "/work/repo", "--target", "origin/main", "--base-revision", "HEAD"];

  const parsed = {
    check: parseCheckArguments({ arguments: given, reportOutputs: [] }),
    pruneDebt: parsePruneDebtArguments({ arguments: given }),
    recordDebt: parseRecordDebtArguments({ arguments: given }),
  };

  expect(parsed).toEqual({
    check: invalid({
      detail:
        "Give --target or --base-revision, not both. --target measures from the branch point with HEAD; --base-revision from the revision itself.",
    }),
    pruneDebt: invalid({
      detail:
        "Give --target or --base-revision, not both. --target measures from the branch point with HEAD; --base-revision from the revision itself.",
    }),
    recordDebt: invalid({
      detail:
        "Give --target or --base-revision, not both. --target measures from the branch point with HEAD; --base-revision from the revision itself.",
    }),
  });
});

it("lets the pre-push check take the target it measures from", () => {
  const given = ["--repo", "/repo", "--pre-push", "upstream", "--target", "upstream/release"];

  const hook = parseCheckArguments({ arguments: given, reportOutputs: [] });

  expect(hook).toEqual({
    outcome: "ok",
    value: {
      repo: "/repo",
      prePushRemote: "upstream",
      baseRevision: undefined,
      target: "upstream/release",
      reportOutput: undefined,
      forfeiture: undefined,
    },
  });
});
