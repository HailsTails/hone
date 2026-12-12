import { describe, expect, it } from "vitest";

import { RUN_SYNOPSIS, RUN_SUBCOMMANDS, runHelpText } from "./run-help.ts";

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

    expect(help).toBe(`usage: hone <command> [options]

Checks a repository against the checks hone.config.json lists, answers its findings by the records in hone-records and prints one verdict.

commands:
  check        check the repository against the checks hone.config.json lists and print the report, ending in its verdict
  project      write the native configuration, hone.<engine>.mjs, and any file that types it beside it, for each engine that runs a listed check through one, printing each file as written or unchanged
  record-debt  add debt to hone-records for each symptom and file the check finds, printing each and what was done
  prune-debt   remove from hone-records the debt a run shows is paid or forfeited and every record it shows is stale, printing each record removed
  authorise    write one authorised location to hone-records from the arguments given, with the why chain given, or with --repoint replace the held location's evidence, printing what was done
  explain      print the chain of a check address, symptom, rule, case or principle in the catalogue the check reads for the repository, Hone's rule set and those hone.config.json names, one line for each link with its page
  upgrade      move a version 1 repository to this version: write hone.config.json, the hone-records folder and the projection, check that this version reports what version 1 reported, then remove the version 1 files

options:
  --help, -h  print this help; after a command, print that command's help
  --version   print the installed version of @hailstails/hone

run hone <command> --help for a command's options and exit codes
`);
  });

  it("prints a command's options and exit codes in version 2's words", () => {
    const help = runHelpText({ topic: "check" });

    expect(help)
      .toBe(`usage: hone check [--repo <dir>] [--base-revision <revision>] [--target <ref>] [--pre-push <remote>] [--report-output <full|actionable|counts|verdict-only>] [--forfeiture <this-run|elsewhere|no-new-findings>]

check the repository against the checks hone.config.json lists and print the report, ending in its verdict

options:
  --repo <dir>
      the folder that holds hone.config.json, usually the repository root; defaults to the current folder
  --base-revision <revision>
      the commit the change is measured from; overrides target in hone.config.json, and is not given with --target; without a base, from this, --target or target in hone.config.json, no debt can be forfeited and no carried record is checked against it
  --target <ref>
      the branch this change lands on, such as origin/main; the change is measured from its branch point with HEAD; overrides target in hone.config.json
  --pre-push <remote>
      read Git pre-push updates from standard input and measure from the branch point of --target, target in hone.config.json, or else the remote's default branch
  --report-output <full|actionable|counts|verdict-only>
      how much of the report to print, over reportOutput in hone.config.json; full when neither is set
  --forfeiture <this-run|elsewhere|no-new-findings>
      check debt for forfeiture in this run, leave it to another, or hold debt to its count at the branch point of --target or target in hone.config.json, over forfeiture in hone.config.json; this-run when neither is set
  --help, -h
      print this help

exit codes:
  0  the verdict is pass
  1  the verdict is fail
  2  a load failure: an input could not be loaded, an engine failed, or Hone failed unexpectedly
`);
  });

  it("prints upgrade's help, the one new command", () => {
    const help = runHelpText({ topic: "upgrade" });

    expect(help).toBe(`usage: hone upgrade [--repo <dir>]

move a version 1 repository to this version: write hone.config.json, the hone-records folder and the projection, check that this version reports what version 1 reported, then remove the version 1 files

options:
  --repo <dir>
      the folder that holds disciplines.json, usually the repository root; defaults to the current folder
  --help, -h
      print this help

exit codes:
  0  the repository was upgraded, or held nothing to upgrade
  1  the upgrade was refused; it changed nothing, or named each file it could not put back
  2  a load failure: an input could not be loaded, or Hone failed unexpectedly
  3  this version is in place, but some version 1 files could not be removed; delete the files printed, then commit
`);
  });

  it("prints explain's help with --name, the --json switch and its three exit codes", () => {
    const help = runHelpText({ topic: "explain" });

    expect(help).toBe(`usage: hone explain [--repo <dir>] --name <name> [--json]

print the chain of a check address, symptom, rule, case or principle in the catalogue the check reads for the repository, Hone's rule set and those hone.config.json names, one line for each link with its page

options:
  --repo <dir>
      the folder that holds hone.config.json, usually the repository root; defaults to the current folder
  --name <name>
      a check address as a finding names it, such as date-used-directly#clock-sources, or the name of a symptom, rule, case or principle
  --json
      print the chain as JSON instead of one line for each link
  --help, -h
      print this help

exit codes:
  0  the name is held and its chain was printed
  1  no check, symptom, rule, case or principle has the name; the closest names held are printed
  2  a load failure: hone.config.json or a rule set could not be read, or Hone failed unexpectedly
`);
  });

  it("lists --repoint in authorise's help with no value", () => {
    const help = runHelpText({ topic: "authorise" });

    expect(help).toContain(
      "\n  --repoint\n      replace the held location with the same answers, file, outside party, case, owes and why chain, changing only --evidence and --root-evidence\n",
    );
  });

  it("describes record-debt's --base-revision as an explicit commit, pointing a branch at --target", () => {
    const help = runHelpText({ topic: "record-debt" });

    expect(help)
      .toBe(`usage: hone record-debt [--repo <dir>] [--base-revision <revision>] [--target <ref>] [--leave <path>]...

add debt to hone-records for each symptom and file the check finds, printing each and what was done

options:
  --repo <dir>
      the folder that holds hone.config.json, usually the repository root; defaults to the current folder
  --base-revision <revision>
      an explicit commit to measure from, overriding target in hone.config.json; for a branch, give --target origin/main or set target in hone.config.json instead; a file it does not hold gets no debt; record-debt needs a base from one of these
  --target <ref>
      the branch this change lands on, such as origin/main; the change is measured from its branch point with HEAD; overrides target in hone.config.json
  --leave <path>
      a file or folder, relative to --repo, that gets no debt because a person records it as an authorised location; give it once for each path
  --help, -h
      print this help

exit codes:
  0  every debt needed was written, or none was needed
  2  a load failure: an input could not be loaded, an engine failed, the records could not be written, or Hone failed unexpectedly
`);
  });

  it("prints prune-debt's help with its exit code 0 agreeing with its summary", () => {
    const help = runHelpText({ topic: "prune-debt" });

    expect(help)
      .toBe(`usage: hone prune-debt [--repo <dir>] [--base-revision <revision>] [--target <ref>] [--forfeiture <this-run|elsewhere|no-new-findings>]

remove from hone-records the debt a run shows is paid or forfeited and every record it shows is stale, printing each record removed

options:
  --repo <dir>
      the folder that holds hone.config.json, usually the repository root; defaults to the current folder
  --base-revision <revision>
      the commit the change is measured from; overrides target in hone.config.json, and is not given with --target; without a base, from this, --target or target in hone.config.json, no debt can be forfeited and no carried record is checked against it
  --target <ref>
      the branch this change lands on, such as origin/main; the change is measured from its branch point with HEAD; overrides target in hone.config.json
  --forfeiture <this-run|elsewhere|no-new-findings>
      check debt for forfeiture in this run, leave it to another, or hold debt to its count at the branch point of --target or target in hone.config.json, over forfeiture in hone.config.json; this-run when neither is set
  --help, -h
      print this help

exit codes:
  0  every debt the run showed paid or forfeited and every record it showed stale was removed, or none was shown
  2  a load failure: an input could not be loaded, an engine failed, the records could not be written, or Hone failed unexpectedly
`);
  });
});

const SPLIT_RECORDS_HELP = `usage: hone split-records [--repo <dir>]

move the exception records from discipline-exceptions.json into the discipline-exceptions folder, one file for each record kind and discipline, printing each file as written or removed

options:
  --repo <dir>
      the folder that holds disciplines.json, usually the repository root; defaults to the current folder
  --help, -h
      print this help

exit codes:
  0  the records were split, or there was nothing to split
  2  a load failure: the records could not be read, placed or written, or Hone failed unexpectedly
`;

const UPGRADE_HELP = `usage: hone upgrade [--repo <dir>]

move a version 1 repository to this version: write hone.config.json, the hone-records folder and the projection, check that this version reports what version 1 reported, then remove the version 1 files

options:
  --repo <dir>
      the folder that holds disciplines.json, usually the repository root; defaults to the current folder
  --help, -h
      print this help

exit codes:
  0  the repository was upgraded, or held nothing to upgrade
  1  the upgrade was refused; it changed nothing, or named each file it could not put back
  2  a load failure: an input could not be loaded, or Hone failed unexpectedly
  3  this version is in place, but some version 1 files could not be removed; delete the files printed, then commit
`;

describe("runHelpText for migration commands", () => {
  it("gives the upgrade command its usage, its one option and its four exit codes", () => {
    const help = runHelpText({ topic: "upgrade" });

    expect(help).toBe(UPGRADE_HELP);
  });

  it("gives the split-records command its usage, what it does, its one option and its exit codes", () => {
    const help = runHelpText({ topic: "split-records" });

    expect(help).toBe(SPLIT_RECORDS_HELP);
  });
});
