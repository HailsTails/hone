import { describe, expect, it } from "vitest";

import { SPECIFICS } from "../../../domain/language-layer/specifics.ts";
import {
  ADOPTION_BASE_REVISION_OPTION,
  AUTHORISE_COMMAND_OPTIONS,
  BASE_REVISION_OPTION,
  COMMANDS,
  REPO_OPTION,
  REPOINT_OPTION,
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
    const options = COMMANDS.check.options;

    expect(options).toEqual([
      {
        name: "--repo",
        takes: "value",
        summary: expect.stringMatching(/\S/),
        need: "optional",
        occurrence: "once",
        value: "<dir>",
      },
      {
        name: "--base-revision",
        takes: "value",
        summary: expect.stringMatching(/\S/),
        need: "optional",
        occurrence: "once",
        value: "<revision>",
      },
      {
        name: "--target",
        takes: "value",
        summary: expect.stringMatching(/\S/),
        need: "optional",
        occurrence: "once",
        value: "<ref>",
      },
      {
        name: "--pre-push",
        takes: "value",
        summary: expect.stringMatching(/\S/),
        need: "optional",
        occurrence: "once",
        value: "<remote>",
      },
      {
        name: "--report-output",
        takes: "value",
        summary: expect.stringMatching(/\S/),
        need: "optional",
        occurrence: "once",
        value: "<full|failures-only|counts|verdict-only>",
      },
      {
        name: "--forfeiture",
        takes: "value",
        summary: expect.stringMatching(/\S/),
        need: "optional",
        occurrence: "once",
        value: "<this-run|elsewhere|no-new-findings>",
      },
      {
        name: "--typed-checks",
        takes: "value",
        summary: expect.stringMatching(/\S/),
        need: "optional",
        occurrence: "once",
        value: "<this-run|elsewhere>",
      },
    ]);
  });

  it("gives authorise --answers once and always, and --outside-party and --target-type once when given", () => {
    const options = AUTHORISE_COMMAND_OPTIONS;

    expect(options).toEqual(
      expect.arrayContaining([
        {
          name: "--answers",
          takes: "value",
          summary: expect.stringMatching(/\S/),
          need: "required",
          occurrence: "once",
          value: "<address>",
        },
        {
          name: "--outside-party",
          takes: "value",
          summary: expect.stringMatching(/\S/),
          need: "optional",
          occurrence: "once",
          value: "<party>",
        },
        {
          name: "--target-type",
          takes: "value",
          summary: expect.stringMatching(/\S/),
          need: "optional",
          occurrence: "once",
          value: "<type>",
        },
      ]),
    );
  });

  it("gives authorise --pattern once when given", () => {
    const options = AUTHORISE_COMMAND_OPTIONS;

    expect(options).toContainEqual({
      name: "--pattern",
      takes: "value",
      summary: expect.stringMatching(/\S/),
      need: "optional",
      occurrence: "once",
      value: "<pattern>",
    });
  });

  it("gives authorise --flagged-name as often as there are names", () => {
    const options = AUTHORISE_COMMAND_OPTIONS;

    expect(options).toContainEqual({
      name: "--flagged-name",
      takes: "value",
      summary: expect.stringMatching(/\S/),
      need: "optional",
      occurrence: "repeated",
      value: "<name>",
    });
  });

  it("gives authorise --repoint, taking no value", () => {
    const options = COMMANDS.authorise.options;

    expect(options).toContainEqual({
      name: "--repoint",
      takes: "nothing",
      summary: expect.stringMatching(/\S/),
    });
  });

  it.each(SPECIFICS)("names the %s binding among the answers --repoint keeps", (specific) => {
    const { summary } = REPOINT_OPTION;

    expect(summary).toContain(specific);
  });

  it("gives explain --repo once, --name once and always, and --json taking no value", () => {
    const options = COMMANDS.explain.options;

    expect(options).toEqual([
      {
        name: "--repo",
        takes: "value",
        summary: expect.stringMatching(/\S/),
        need: "optional",
        occurrence: "once",
        value: "<dir>",
      },
      {
        name: "--name",
        takes: "value",
        summary: expect.stringMatching(/\S/),
        need: "required",
        occurrence: "once",
        value: "<name>",
      },
      { name: "--json", takes: "nothing", summary: expect.stringMatching(/\S/) },
    ]);
  });

  it("gives project only --repo", () => {
    const options = COMMANDS.project.options;

    expect(options).toEqual([
      {
        name: "--repo",
        takes: "value",
        summary: expect.stringMatching(/\S/),
        need: "optional",
        occurrence: "once",
        value: "<dir>",
      },
    ]);
  });

  it("describes the base options by what each measures from and what each overrides", () => {
    const summaries = [
      BASE_REVISION_OPTION.summary,
      TARGET_OPTION.summary,
      ADOPTION_BASE_REVISION_OPTION.summary,
    ];

    expect(summaries).toEqual([
      expect.stringMatching(
        /\bhone\.config\.json\b.*--target\b.*--target\b.*\bhone\.config\.json\b/u,
      ),
      expect.stringMatching(/\borigin\/main\b.*\bHEAD\b.*\bhone\.config\.json\b/u),
      expect.stringMatching(
        /\bhone\.config\.json\b.*--target origin\/main\b.*\bhone\.config\.json\b/u,
      ),
    ]);
  });

  it("names hone.config.json for --repo, and disciplines.json only for the commands that take a version 1 repository", () => {
    expect(REPO_OPTION.summary).toMatch(/\bhone\.config\.json\b/u);
    expect(COMMANDS.upgrade.options).toEqual([VERSION_ONE_REPO_OPTION]);
    expect(COMMANDS["split-records"].options).toEqual([VERSION_ONE_REPO_OPTION]);
    expect(VERSION_ONE_REPO_OPTION.summary).toMatch(/\bdisciplines\.json\b/u);
  });
});
