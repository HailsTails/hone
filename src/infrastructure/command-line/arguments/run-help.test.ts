import { describe, expect, it } from "vitest";

import { RUN_COMMANDS, RUN_SUBCOMMANDS, RUN_SYNOPSIS, runHelpText } from "./run-help.ts";

describe("the version 2 commands", () => {
  it("are check, project, record-debt, prune-debt, authorise, explain and upgrade, with split-records gone", () => {
    expect(RUN_SUBCOMMANDS).toEqual([
      "check",
      "project",
      "record-debt",
      "prune-debt",
      "authorise",
      "explain",
      "upgrade",
    ]);
  });

  it("print a synopsis of every command's usage", () => {
    expect(RUN_SYNOPSIS)
      .toBe(`hone check [--repo <dir>] [--base-revision <revision>] [--target <ref>] [--pre-push <remote>] [--report-output <full|actionable|counts|verdict-only>] [--forfeiture <this-run|elsewhere|no-new-findings>]
hone project [--repo <dir>]
hone record-debt [--repo <dir>] [--base-revision <revision>] [--target <ref>] [--leave <path>]...
hone prune-debt [--repo <dir>] [--base-revision <revision>] [--target <ref>] [--forfeiture <this-run|elsewhere|no-new-findings>]
hone authorise [--repo <dir>] --answers <address> --file <path> [--outside-party <party>] [--target-type <type>] --case <case> --owes <principle> --why <question>... --because <answer>... --evidence <evidence>... --root-cause <text> --root-evidence <text> --readback <text> --owner <owner> [--repoint]
hone explain [--repo <dir>] --name <name> [--json]
hone upgrade [--repo <dir>]
hone --help
hone --version
`);
  });
});

describe("runHelpText", () => {
  it("prints the tool's help with each command's summary", () => {
    const help = runHelpText({ topic: "tool" });

    expect(help).toMatch(
      /^usage: hone <command> \[options\]\n\n\S.*\n\ncommands:\n {2}check {8}\S.*\n {2}project {6}\S.*\n {2}record-debt {2}\S.*\n {2}prune-debt {3}\S.*\n {2}authorise {4}\S.*\n {2}explain {6}\S.*\n {2}upgrade {6}\S.*\n\noptions:\n {2}--help, -h {2}\S.*\n {2}--version {3}.*@hailstails\/hone\b.*\n\n.*\bhone <command> --help\b.*\n$/u,
    );
  });

  it("gives each command a summary of its own", () => {
    const summaries = [
      RUN_COMMANDS.check.summary,
      RUN_COMMANDS.project.summary,
      RUN_COMMANDS["record-debt"].summary,
      RUN_COMMANDS["prune-debt"].summary,
      RUN_COMMANDS.authorise.summary,
      RUN_COMMANDS.explain.summary,
      RUN_COMMANDS.upgrade.summary,
    ];

    const distinct = new Set(summaries);

    expect([...distinct]).toEqual(summaries);
  });

  it.each([
    { topic: "tool", summary: RUN_COMMANDS.check.summary },
    { topic: "tool", summary: RUN_COMMANDS.project.summary },
    { topic: "tool", summary: RUN_COMMANDS["record-debt"].summary },
    { topic: "tool", summary: RUN_COMMANDS["prune-debt"].summary },
    { topic: "tool", summary: RUN_COMMANDS.authorise.summary },
    { topic: "tool", summary: RUN_COMMANDS.explain.summary },
    { topic: "tool", summary: RUN_COMMANDS.upgrade.summary },
    { topic: "project", summary: RUN_COMMANDS.project.summary },
    { topic: "upgrade", summary: RUN_COMMANDS.upgrade.summary },
  ] as const)(
    "prints in $topic's help the summary its command holds: $summary",
    ({ topic, summary }) => {
      const help = runHelpText({ topic });

      expect(help).toContain(summary);
    },
  );

  it("prints a command's options and exit codes in version 2's words", () => {
    const help = runHelpText({ topic: "check" });

    expect(help).toMatch(
      /^usage: hone check \[--repo <dir>\] \[--base-revision <revision>\] \[--target <ref>\] \[--pre-push <remote>\] \[--report-output <full\|actionable\|counts\|verdict-only>\] \[--forfeiture <this-run\|elsewhere\|no-new-findings>\]\n\n\S.*\n\noptions:\n  --repo <dir>\n {6}\S.*\n  --base-revision <revision>\n {6}(?!.*origin\/main)\S.*\n  --target <ref>\n {6}\S.*\n  --pre-push <remote>\n {6}\S.*\n  --report-output <full\|actionable\|counts\|verdict-only>\n {6}\S.*\n  --forfeiture <this-run\|elsewhere\|no-new-findings>\n {6}\S.*\n  --help, -h\n {6}\S.*\n\nexit codes:\n {2}0 {2}\S.*\n {2}1 {2}\S.*\n {2}2 {2}\S.*\n$/u,
    );
  });

  it("prints explain's help with --name, the --json switch and its three exit codes", () => {
    const help = runHelpText({ topic: "explain" });

    expect(help).toMatch(
      /^usage: hone explain \[--repo <dir>\] --name <name> \[--json\]\n\n\S.*\n\noptions:\n  --repo <dir>\n {6}\S.*\n  --name <name>\n {6}\S.*\n  --json\n {6}\S.*\n  --help, -h\n {6}\S.*\n\nexit codes:\n {2}0 {2}\S.*\n {2}1 {2}\S.*\n {2}2 {2}\S.*\n$/u,
    );
  });

  it("lists --repoint in authorise's help with no value", () => {
    const help = runHelpText({ topic: "authorise" });

    expect(help).toMatch(
      /\n {2}--repoint\n {6}.*--evidence\b.*--root-evidence\b[\s\S]*\n {2}2 {2}.*\bload failure\b/u,
    );
  });

  it("describes record-debt's --base-revision as an explicit commit, pointing a branch at --target", () => {
    const help = runHelpText({ topic: "record-debt" });

    expect(help).toMatch(
      /^usage: hone record-debt \[--repo <dir>\] \[--base-revision <revision>\] \[--target <ref>\] \[--leave <path>\]\.\.\.\n\n\S.*\n\noptions:\n  --repo <dir>\n {6}\S.*\n  --base-revision <revision>\n {6}.*--target origin\/main\b.*\n  --target <ref>\n {6}\S.*\n  --leave <path>\n {6}\S.*\n  --help, -h\n {6}\S.*\n\nexit codes:\n {2}0 {2}\S.*\n {2}2 {2}\S.*\n$/u,
    );
  });

  it("prints prune-debt's help with its exit code 0 agreeing with its summary", () => {
    const help = runHelpText({ topic: "prune-debt" });

    expect(help).toMatch(
      /^usage: hone prune-debt \[--repo <dir>\] \[--base-revision <revision>\] \[--target <ref>\] \[--forfeiture <this-run\|elsewhere\|no-new-findings>\]\n\n\S.*\n\noptions:\n  --repo <dir>\n {6}\S.*\n  --base-revision <revision>\n {6}\S.*\n  --target <ref>\n {6}\S.*\n  --forfeiture <this-run\|elsewhere\|no-new-findings>\n {6}\S.*\n  --help, -h\n {6}\S.*\n\nexit codes:\n {2}0 {2}\S.*\n {2}2 {2}\S.*\n$/u,
    );
  });
});

describe("runHelpText for migration commands", () => {
  it("gives the upgrade command its usage, its one option and its four exit codes", () => {
    const help = runHelpText({ topic: "upgrade" });

    expect(help).toMatch(
      /^usage: hone upgrade \[--repo <dir>\]\n\n\S.*\n\noptions:\n  --repo <dir>\n {6}\S.*\n  --help, -h\n {6}\S.*\n\nexit codes:\n {2}0 {2}\S.*\n {2}1 {2}\S.*\n {2}2 {2}\S.*\n {2}3 {2}\S.*\n$/u,
    );
  });

  it("gives the split-records command its usage, what it does, its one option and its exit codes", () => {
    const help = runHelpText({ topic: "split-records" });

    expect(help).toMatch(
      /^usage: hone split-records \[--repo <dir>\]\n\n\S.*\n\noptions:\n  --repo <dir>\n {6}\S.*\n  --help, -h\n {6}\S.*\n\nexit codes:\n {2}0 {2}\S.*\n {2}2 {2}\S.*\n$/u,
    );
  });
});
