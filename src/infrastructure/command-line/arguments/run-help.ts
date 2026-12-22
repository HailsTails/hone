import type {
  CommandOption,
  Subcommand,
  ValueOption,
} from "../../../domain/command-line/command-options.ts";
import { RECORDS_FOLDER } from "../../../domain/records/hone-records/records-layout.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import { VERSION_TWO_REPORT_OUTPUTS } from "../../../domain/settings/report-output.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import {
  AUTHORISE_COMMAND_OPTIONS,
  COMMANDS,
  EXPLAIN_SUBCOMMAND,
  FORFEITURE_OPTION,
  type CommandSpec,
  HELP_FLAGS,
  type HelpTopic,
  PRE_PUSH_OPTION,
  REPOINT_OPTION,
  SPLIT_RECORDS_SUBCOMMAND,
  TARGET_OPTION,
  UPGRADE_SUBCOMMAND,
  VERSION_FLAG,
} from "./command-line.ts";

type RunSubcommands = readonly [
  "check",
  "project",
  "record-debt",
  "prune-debt",
  "authorise",
  "explain",
  "upgrade",
];

export type RunSubcommand = RunSubcommands[number];

type HelpEntry = { readonly term: string; readonly text: string };

export const RUN_SUBCOMMANDS: RunSubcommands = [
  "check",
  "project",
  "record-debt",
  "prune-debt",
  "authorise",
  "explain",
  "upgrade",
];

const COMMAND = TOOL_IDENTITY.command;

const DESCRIPTION = `Checks a repository against the checks ${SETTINGS_FILE_NAME} lists, answers its findings by the records in ${RECORDS_FOLDER} and prints one verdict.`;

const INDENT = "  ";

const DESCRIPTION_INDENT = "      ";

const COLUMN_GAP = 2;

const HELP_TERM = HELP_FLAGS.join(", ");

const LOAD_FAILURE_EXIT = "a load failure: an input could not be loaded, an engine failed";

const choiceValue = (request: { readonly choices: readonly string[] }): string =>
  `<${request.choices.join("|")}>`;

const REPO_OPTION: ValueOption = {
  takes: "value",
  name: "--repo",
  value: "<dir>",
  need: "optional",
  occurrence: "once",
  summary: `the folder that holds ${SETTINGS_FILE_NAME}, usually the repository root; defaults to the current folder`,
};

const BASE_REVISION_OPTION: ValueOption = {
  takes: "value",
  name: "--base-revision",
  value: "<revision>",
  need: "optional",
  occurrence: "once",
  summary: `the commit the change is measured from; overrides target in ${SETTINGS_FILE_NAME}, and is not given with ${TARGET_OPTION.name}; without a base, from this, ${TARGET_OPTION.name} or target in ${SETTINGS_FILE_NAME}, no debt can be forfeited and no carried record is checked against it`,
};

const REPORT_OUTPUT_OPTION: ValueOption = {
  takes: "value",
  name: "--report-output",
  value: choiceValue({ choices: VERSION_TWO_REPORT_OUTPUTS }),
  need: "optional",
  occurrence: "once",
  summary: `how much of the report to print, over reportOutput in ${SETTINGS_FILE_NAME}; full when neither is set`,
};

const ADOPTION_BASE_REVISION_OPTION: ValueOption = {
  takes: "value",
  name: "--base-revision",
  value: "<revision>",
  need: "optional",
  occurrence: "once",
  summary: `an explicit commit to measure from, overriding target in ${SETTINGS_FILE_NAME}; for a branch, give ${TARGET_OPTION.name} origin/main or set target in ${SETTINGS_FILE_NAME} instead; given one, it writes a missing findings count on a file the change did not touch`,
};

const LEAVE_OPTION: ValueOption = {
  takes: "value",
  name: "--leave",
  value: "<path>",
  need: "optional",
  occurrence: "repeated",
  summary:
    "a file or folder, relative to --repo, that gets no debt because a person records it as an authorised location; give it once for each path",
};

export const RUN_COMMANDS: Readonly<Record<Subcommand, CommandSpec>> = {
  check: {
    summary: `check the repository against the checks ${SETTINGS_FILE_NAME} lists and print the report, ending in its verdict`,
    options: [
      REPO_OPTION,
      BASE_REVISION_OPTION,
      TARGET_OPTION,
      PRE_PUSH_OPTION,
      REPORT_OUTPUT_OPTION,
      FORFEITURE_OPTION,
    ],
    exits: [
      { code: 0, meaning: "the verdict is pass" },
      { code: 1, meaning: "the verdict is fail" },
      { code: 2, meaning: `${LOAD_FAILURE_EXIT}, or Hone failed unexpectedly` },
    ],
  },
  project: {
    summary:
      "write the native configuration, hone.<engine>.mjs, and any file that types it beside it, for each engine that runs a listed check through one, printing each file as written or unchanged",
    options: [REPO_OPTION],
    exits: [
      { code: 0, meaning: "every projection was written or already current" },
      { code: 2, meaning: "any failure" },
    ],
  },
  "record-debt": {
    summary: `add debt to ${RECORDS_FOLDER} for each symptom and file the check finds, printing each and what was done`,
    options: [REPO_OPTION, ADOPTION_BASE_REVISION_OPTION, TARGET_OPTION, LEAVE_OPTION],
    exits: [
      { code: 0, meaning: "every debt needed was written, or none was needed" },
      {
        code: 2,
        meaning: `${LOAD_FAILURE_EXIT}, the records could not be written, or Hone failed unexpectedly`,
      },
    ],
  },
  "prune-debt": {
    summary: `remove from ${RECORDS_FOLDER} the debt a run shows is paid or forfeited and every record it shows is stale, printing each record removed`,
    options: [REPO_OPTION, BASE_REVISION_OPTION, TARGET_OPTION, FORFEITURE_OPTION],
    exits: [
      {
        code: 0,
        meaning:
          "every debt the run showed paid or forfeited and every record it showed stale was removed, or none was shown",
      },
      {
        code: 2,
        meaning: `${LOAD_FAILURE_EXIT}, the records could not be written, or Hone failed unexpectedly`,
      },
    ],
  },
  authorise: {
    summary: `write one authorised location to ${RECORDS_FOLDER} from the arguments given, with the why chain given, or with --repoint replace the held location's evidence, printing what was done`,
    options: [REPO_OPTION, ...AUTHORISE_COMMAND_OPTIONS, REPOINT_OPTION],
    exits: [
      {
        code: 0,
        meaning:
          "the location was written or repointed, was already held, was not held, or was refused with each reason printed",
      },
      {
        code: 2,
        meaning: `${LOAD_FAILURE_EXIT}, the records could not be written, or Hone failed unexpectedly`,
      },
    ],
  },
  [EXPLAIN_SUBCOMMAND]: {
    summary: `print the chain of a check address, symptom, rule, case or principle in the catalogue the check reads for the repository, Hone's rule set and those ${SETTINGS_FILE_NAME} names, one line for each link with its page`,
    options: COMMANDS[EXPLAIN_SUBCOMMAND].options,
    exits: [
      { code: 0, meaning: "the name is held and its chain was printed" },
      {
        code: 1,
        meaning:
          "no check, symptom, rule, case or principle has the name; the closest names held are printed",
      },
      {
        code: 2,
        meaning: `a load failure: ${SETTINGS_FILE_NAME} or a rule set could not be read, or Hone failed unexpectedly`,
      },
    ],
  },
  [UPGRADE_SUBCOMMAND]: COMMANDS[UPGRADE_SUBCOMMAND],
  [SPLIT_RECORDS_SUBCOMMAND]: COMMANDS[SPLIT_RECORDS_SUBCOMMAND],
};

const alignedEntries = (request: { readonly entries: readonly HelpEntry[] }): readonly string[] => {
  const width = Math.max(...request.entries.map((entry) => entry.term.length)) + COLUMN_GAP;
  return request.entries.map((entry) => `${INDENT}${entry.term.padEnd(width)}${entry.text}`);
};

const stackedEntries = (request: { readonly entries: readonly HelpEntry[] }): readonly string[] =>
  request.entries.flatMap((entry) => [
    `${INDENT}${entry.term}`,
    `${DESCRIPTION_INDENT}${entry.text}`,
  ]);

const optionTerm = (request: { readonly option: CommandOption }): string => {
  const { option } = request;
  switch (option.takes) {
    case "value":
      return `${option.name} ${option.value}`;
    case "nothing":
      return option.name;
  }
};

const usageTerm = (request: { readonly option: CommandOption }): string => {
  const { option } = request;
  switch (option.takes) {
    case "value": {
      const term = optionTerm(request);
      const given = option.need === "required" ? term : `[${term}]`;
      return option.occurrence === "repeated" ? `${given}...` : given;
    }
    case "nothing":
      return `[${optionTerm(request)}]`;
  }
};

const commandUsage = (request: { readonly subcommand: Subcommand }): string =>
  `${COMMAND} ${request.subcommand} ${RUN_COMMANDS[request.subcommand].options.map((option) => usageTerm({ option })).join(" ")}`;

const helpLines = (request: { readonly blocks: readonly (readonly string[])[] }): string =>
  `${request.blocks.map((block) => block.join("\n")).join("\n\n")}\n`;

const toolHelp = (): string =>
  helpLines({
    blocks: [
      [`usage: ${COMMAND} <command> [options]`],
      [DESCRIPTION],
      [
        "commands:",
        ...alignedEntries({
          entries: RUN_SUBCOMMANDS.map((subcommand) => ({
            term: subcommand,
            text: RUN_COMMANDS[subcommand].summary,
          })),
        }),
      ],
      [
        "options:",
        ...alignedEntries({
          entries: [
            {
              term: HELP_TERM,
              text: "print this help; after a command, print that command's help",
            },
            {
              term: VERSION_FLAG,
              text: `print the installed version of ${TOOL_IDENTITY.packageName}`,
            },
          ],
        }),
      ],
      [`run ${COMMAND} <command> --help for a command's options and exit codes`],
    ],
  });

const subcommandHelp = (request: { readonly subcommand: Subcommand }): string => {
  const spec = RUN_COMMANDS[request.subcommand];
  return helpLines({
    blocks: [
      [`usage: ${commandUsage(request)}`],
      [spec.summary],
      [
        "options:",
        ...stackedEntries({
          entries: [
            ...spec.options.map((option) => ({
              term: optionTerm({ option }),
              text: option.summary,
            })),
            { term: HELP_TERM, text: "print this help" },
          ],
        }),
      ],
      [
        "exit codes:",
        ...alignedEntries({
          entries: spec.exits.map((exit) => ({ term: String(exit.code), text: exit.meaning })),
        }),
      ],
    ],
  });
};

export const runHelpText = (request: { readonly topic: HelpTopic }): string =>
  request.topic === "tool" ? toolHelp() : subcommandHelp({ subcommand: request.topic });

export const RUN_SYNOPSIS = `${[...RUN_SUBCOMMANDS.map((subcommand) => commandUsage({ subcommand })), `${COMMAND} ${HELP_FLAGS[0]}`, `${COMMAND} ${VERSION_FLAG}`].join("\n")}\n`;
