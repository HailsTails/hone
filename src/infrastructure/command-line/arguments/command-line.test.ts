import { describe, expect, it } from "vitest";

import {
  ADOPTION_BASE_REVISION_OPTION,
  AUTHORISE_COMMAND_OPTIONS,
  BASE_REVISION_OPTION,
  COMMANDS,
  REPO_OPTION,
  TARGET_OPTION,
  VERSION_ONE_REPO_OPTION,
  subcommandOf,
} from "./command-line.ts";

describe("subcommandOf", () => {
  it.each([
    { given: "check", expected: "check" },
    { given: "project", expected: "project" },
    { given: "explain", expected: "explain" },
    { given: "lint", expected: undefined },
    { given: undefined, expected: undefined },
  ])("reads $given as $expected", ({ given, expected }) => {
    const subcommand = subcommandOf({ given });

    expect(subcommand).toBe(expected);
  });
});

describe("COMMANDS", () => {
  it("names the value choices of each check option from the values the option accepts", () => {
    expect(COMMANDS.check.options).toMatchObject([
      { name: "--repo", value: "<dir>", need: "optional" },
      { name: "--base-revision", value: "<revision>", need: "optional" },
      { name: "--target", value: "<ref>", need: "optional" },
      { name: "--pre-push", value: "<remote>", need: "optional", occurrence: "once" },
      {
        name: "--report-output",
        value: "<full|failures-only|counts|verdict-only>",
        need: "optional",
      },
      { name: "--forfeiture", value: "<this-run|elsewhere|no-new-findings>", need: "optional" },
    ]);
  });

  it("gives authorise --answers once and always, and --outside-party and --target-type once when given", () => {
    expect(AUTHORISE_COMMAND_OPTIONS).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "--answers", need: "required", occurrence: "once" }),
        expect.objectContaining({
          name: "--outside-party",
          value: "<party>",
          need: "optional",
          occurrence: "once",
        }),
        expect.objectContaining({
          name: "--target-type",
          value: "<type>",
          need: "optional",
          occurrence: "once",
        }),
      ]),
    );
  });

  it("gives authorise --repoint, taking no value", () => {
    const options = COMMANDS.authorise.options;

    expect(options).toContainEqual(
      expect.objectContaining({ takes: "nothing", name: "--repoint" }),
    );
  });

  it("gives explain --repo once, --name once and always, and --json taking no value", () => {
    const options = COMMANDS.explain.options;

    expect(options).toMatchObject([
      { name: "--repo", takes: "value", need: "optional", occurrence: "once" },
      { name: "--name", takes: "value", need: "required", occurrence: "once" },
      { name: "--json", takes: "nothing" },
    ]);
  });

  it("gives project only --repo", () => {
    expect(COMMANDS.project.options).toMatchObject([{ name: "--repo", need: "optional" }]);
  });

  it("describes the base options by what each measures from and what each overrides", () => {
    const summaries = [
      BASE_REVISION_OPTION.summary,
      TARGET_OPTION.summary,
      ADOPTION_BASE_REVISION_OPTION.summary,
    ];

    expect(summaries).toEqual([
      "the commit the change is measured from; overrides target in hone.config.json, and is not given with --target; without a base, from this, --target or target in hone.config.json, no file carve-out can be forfeited",
      "the branch this change lands on, such as origin/main; the change is measured from its branch point with HEAD; overrides target in hone.config.json",
      "an explicit commit to measure from, overriding target in hone.config.json; for a branch, give --target origin/main or set target in hone.config.json instead; a file it does not hold gets no record; record-debt needs a base from one of these",
    ]);
  });

  it("names hone.config.json for --repo, and disciplines.json only for the commands that take a version 1 repository", () => {
    expect(REPO_OPTION.summary).toBe(
      "the folder that holds hone.config.json, usually the repository root; defaults to the current folder",
    );
    expect(COMMANDS.upgrade.options).toEqual([VERSION_ONE_REPO_OPTION]);
    expect(COMMANDS["split-records"].options).toEqual([VERSION_ONE_REPO_OPTION]);
    expect(VERSION_ONE_REPO_OPTION.summary).toBe(
      "the folder that holds disciplines.json, usually the repository root; defaults to the current folder",
    );
  });
});
