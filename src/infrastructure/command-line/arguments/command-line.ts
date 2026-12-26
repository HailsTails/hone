import type { ExitCode } from "../../../application/ports/host/process-port.ts";
import type {
  CommandOption,
  Subcommand,
  Subcommands,
  SwitchOption,
  SwitchOptionNames,
  ValueOption,
  ValueOptionName,
  ValueOptionNames,
} from "../../../domain/command-line/command-options.ts";
import { SPECIFICS } from "../../../domain/language-layer/specifics.ts";
import { ASSESSING_RUNS, FORFEITURE_ASSESSMENTS } from "../../../domain/settings/assessment.ts";
import { REPORT_OUTPUTS } from "../../../domain/settings/report-output.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import { PRUNE_DEBT_SUBCOMMAND, RECORD_DEBT_SUBCOMMAND } from "./subcommand-names.ts";

export const SPLIT_RECORDS_SUBCOMMAND = "split-records";

export const AUTHORISE_SUBCOMMAND = "authorise";

export const UPGRADE_SUBCOMMAND = "upgrade";

export const EXPLAIN_SUBCOMMAND = "explain";

export const SUBCOMMANDS: Subcommands = [
  "check",
  "project",
  RECORD_DEBT_SUBCOMMAND,
  PRUNE_DEBT_SUBCOMMAND,
  AUTHORISE_SUBCOMMAND,
  EXPLAIN_SUBCOMMAND,
  SPLIT_RECORDS_SUBCOMMAND,
  UPGRADE_SUBCOMMAND,
];

export const VALUE_OPTION_NAMES: ValueOptionNames = [
  "--repo",
  "--base-revision",
  "--target",
  "--pre-push",
  "--report-output",
  "--forfeiture",
  "--typed-checks",
  "--leave",
  "--answers",
  "--file",
  "--outside-party",
  "--target-type",
  "--flagged-name",
  "--pattern",
  "--case",
  "--owes",
  "--why",
  "--because",
  "--evidence",
  "--root-cause",
  "--root-evidence",
  "--readback",
  "--owner",
  "--name",
];

export const SWITCH_OPTION_NAMES: SwitchOptionNames = ["--repoint", "--json"];

type MigrationSubcommand = typeof SPLIT_RECORDS_SUBCOMMAND | typeof UPGRADE_SUBCOMMAND;

export type HelpTopic = "tool" | Subcommand;

export type ExitMeaning = {
  readonly code: ExitCode;
  readonly meaning: string;
};

export type CommandSpec = {
  readonly summary: string;
  readonly options: readonly CommandOption[];
  readonly exits: readonly ExitMeaning[];
};

export const HELP_FLAGS: readonly string[] = ["--help", "-h"];

export const VERSION_FLAG = "--version";

const choiceValue = (request: { readonly choices: readonly string[] }): string =>
  `<${request.choices.join("|")}>`;

export const REPO_OPTION: ValueOption = {
  takes: "value",
  name: "--repo",
  value: "<dir>",
  need: "optional",
  occurrence: "once",
  summary:
    "the folder that holds hone.config.json, usually the repository root; defaults to the current folder",
};

export const VERSION_ONE_REPO_OPTION: ValueOption = {
  ...REPO_OPTION,
  summary:
    "the folder that holds disciplines.json, usually the repository root; defaults to the current folder",
};

export const TARGET_OPTION: ValueOption = {
  takes: "value",
  name: "--target",
  value: "<ref>",
  need: "optional",
  occurrence: "once",
  summary: `the branch this change lands on, such as origin/main; the change is measured from its branch point with HEAD; overrides target in ${SETTINGS_FILE_NAME}`,
};

export const BASE_REVISION_OPTION: ValueOption = {
  takes: "value",
  name: "--base-revision",
  value: "<revision>",
  need: "optional",
  occurrence: "once",
  summary: `the commit the change is measured from; overrides target in ${SETTINGS_FILE_NAME}, and is not given with ${TARGET_OPTION.name}; without a base, from this, ${TARGET_OPTION.name} or target in ${SETTINGS_FILE_NAME}, no file carve-out can be forfeited`,
};

export const PRE_PUSH_OPTION: ValueOption = {
  takes: "value",
  name: "--pre-push",
  value: "<remote>",
  need: "optional",
  occurrence: "once",
  summary: `read Git pre-push updates from standard input and measure from the branch point of --target, target in ${SETTINGS_FILE_NAME}, or else the remote's default branch`,
};

export const REPORT_OUTPUT_OPTION: ValueOption = {
  takes: "value",
  name: "--report-output",
  value: choiceValue({ choices: REPORT_OUTPUTS }),
  need: "optional",
  occurrence: "once",
  summary:
    "how much of the report to print, over reportOutput in hone.config.json; full when neither is set",
};

export const FORFEITURE_OPTION: ValueOption = {
  takes: "value",
  name: "--forfeiture",
  value: choiceValue({ choices: FORFEITURE_ASSESSMENTS }),
  need: "optional",
  occurrence: "once",
  summary: `check debt for forfeiture in this run, leave it to another, or hold debt to its count at the branch point of --target or target in ${SETTINGS_FILE_NAME}, over forfeiture in ${SETTINGS_FILE_NAME}; this-run when neither is set`,
};

export const TYPED_CHECKS_OPTION: ValueOption = {
  takes: "value",
  name: "--typed-checks",
  value: choiceValue({ choices: ASSESSING_RUNS }),
  need: "optional",
  occurrence: "once",
  summary:
    "run the listed checks that read types in this run, or leave them to another; this-run when not given",
};

export const ADOPTION_BASE_REVISION_OPTION: ValueOption = {
  takes: "value",
  name: "--base-revision",
  value: "<revision>",
  need: "optional",
  occurrence: "once",
  summary: `an explicit commit to measure from, overriding target in ${SETTINGS_FILE_NAME}; for a branch, give ${TARGET_OPTION.name} origin/main or set target in ${SETTINGS_FILE_NAME} instead`,
};

export const LEAVE_OPTION: ValueOption = {
  takes: "value",
  name: "--leave",
  value: "<path>",
  need: "optional",
  occurrence: "repeated",
  summary:
    "a file or folder, relative to --repo, that gets no record because a person records it as an authorised location; give it once for each path",
};

const onceRequired = (request: {
  readonly name: ValueOptionName;
  readonly value: string;
  readonly summary: string;
}): ValueOption => ({
  ...request,
  takes: "value",
  need: "required",
  occurrence: "once",
});

const repeatedRequired = (request: {
  readonly name: ValueOptionName;
  readonly value: string;
  readonly summary: string;
}): ValueOption => ({
  ...request,
  takes: "value",
  need: "required",
  occurrence: "repeated",
});

export type AuthoriseOptionName =
  | "answers"
  | "file"
  | "outsideParty"
  | "targetType"
  | "flaggedName"
  | "pattern"
  | "case"
  | "owes"
  | "why"
  | "because"
  | "evidence"
  | "rootCause"
  | "rootEvidence"
  | "readback"
  | "owner";

export const AUTHORISE_OPTIONS: Readonly<Record<AuthoriseOptionName, ValueOption>> = {
  answers: onceRequired({
    name: "--answers",
    value: "<address>",
    summary: "the symptom#check the location answers, by the catalogue's names",
  }),
  file: onceRequired({
    name: "--file",
    value: "<path>",
    summary: "the file the location is for, relative to --repo",
  }),
  outsideParty: {
    takes: "value",
    name: "--outside-party",
    value: "<party>",
    need: "optional",
    occurrence: "once",
    summary:
      "the package, or the module such as node:fs, the location is for, when its symptom binds an outside party",
  },
  targetType: {
    takes: "value",
    name: "--target-type",
    value: "<type>",
    need: "optional",
    occurrence: "once",
    summary:
      "the target type the location is for, as the finding reports it, when its symptom binds a target type",
  },
  flaggedName: {
    takes: "value",
    name: "--flagged-name",
    value: "<name>",
    need: "optional",
    occurrence: "repeated",
    summary:
      "a name the location is for, as the finding reports it, when its symptom binds flagged names; give it once for each name",
  },
  pattern: {
    takes: "value",
    name: "--pattern",
    value: "<pattern>",
    need: "optional",
    occurrence: "once",
    summary:
      "the regular expression the location is for, as the finding reports it, when its symptom binds a pattern",
  },
  case: onceRequired({
    name: "--case",
    value: "<case>",
    summary: "the case the file is, as the cases page names it",
  }),
  owes: onceRequired({
    name: "--owes",
    value: "<principle>",
    summary: "the principle the case owes, as the cases page names it",
  }),
  why: repeatedRequired({
    name: "--why",
    value: "<question>",
    summary:
      "one why of the chain, a question; give it, --because and --evidence once for each why, in order",
  }),
  because: repeatedRequired({
    name: "--because",
    value: "<answer>",
    summary: "the answer to the why in the same place",
  }),
  evidence: repeatedRequired({
    name: "--evidence",
    value: "<evidence>",
    summary:
      "what shows the answer, for the why in the same place: a path and the function, type or key it means, not a line number",
  }),
  rootCause: onceRequired({
    name: "--root-cause",
    value: "<text>",
    summary: "the cause the fifth why names",
  }),
  rootEvidence: onceRequired({
    name: "--root-evidence",
    value: "<text>",
    summary:
      "the evidence that the cause still holds: what was run or read today, and what it showed",
  }),
  readback: onceRequired({
    name: "--readback",
    value: "<text>",
    summary: "the chain read back from the cause to the file",
  }),
  owner: onceRequired({
    name: "--owner",
    value: "<owner>",
    summary: "who decides whether this stays",
  }),
};

export const AUTHORISE_COMMAND_OPTIONS: readonly CommandOption[] = [
  AUTHORISE_OPTIONS.answers,
  AUTHORISE_OPTIONS.file,
  AUTHORISE_OPTIONS.outsideParty,
  AUTHORISE_OPTIONS.targetType,
  AUTHORISE_OPTIONS.flaggedName,
  AUTHORISE_OPTIONS.pattern,
  AUTHORISE_OPTIONS.case,
  AUTHORISE_OPTIONS.owes,
  AUTHORISE_OPTIONS.why,
  AUTHORISE_OPTIONS.because,
  AUTHORISE_OPTIONS.evidence,
  AUTHORISE_OPTIONS.rootCause,
  AUTHORISE_OPTIONS.rootEvidence,
  AUTHORISE_OPTIONS.readback,
  AUTHORISE_OPTIONS.owner,
];

export const REPOINT_OPTION: SwitchOption = {
  takes: "nothing",
  name: "--repoint",
  summary: `replace the held location with the same answers, file, binding ${choiceValue({ choices: SPECIFICS })}, case, owes and why chain, changing only --evidence and --root-evidence`,
};

export const NAME_OPTION: ValueOption = onceRequired({
  name: "--name",
  value: "<name>",
  summary:
    "a check address as a finding names it, such as date-used-directly#clock-sources, or the name of a symptom, rule, case or principle",
});

export const JSON_OPTION: SwitchOption = {
  takes: "nothing",
  name: "--json",
  summary: "print the chain as JSON instead of one line for each link",
};

export const COMMANDS: Readonly<Record<Subcommand, Pick<CommandSpec, "options">>> &
  Readonly<Record<MigrationSubcommand, CommandSpec>> = {
  check: {
    options: [
      REPO_OPTION,
      BASE_REVISION_OPTION,
      TARGET_OPTION,
      PRE_PUSH_OPTION,
      REPORT_OUTPUT_OPTION,
      FORFEITURE_OPTION,
      TYPED_CHECKS_OPTION,
    ],
  },
  project: { options: [REPO_OPTION] },
  [RECORD_DEBT_SUBCOMMAND]: {
    options: [REPO_OPTION, ADOPTION_BASE_REVISION_OPTION, TARGET_OPTION, LEAVE_OPTION],
  },
  [PRUNE_DEBT_SUBCOMMAND]: {
    options: [REPO_OPTION, BASE_REVISION_OPTION, TARGET_OPTION, FORFEITURE_OPTION],
  },
  [AUTHORISE_SUBCOMMAND]: { options: [REPO_OPTION, ...AUTHORISE_COMMAND_OPTIONS, REPOINT_OPTION] },
  [EXPLAIN_SUBCOMMAND]: { options: [REPO_OPTION, NAME_OPTION, JSON_OPTION] },
  [SPLIT_RECORDS_SUBCOMMAND]: {
    summary:
      "move the exception records from discipline-exceptions.json into the discipline-exceptions folder, one file for each record kind and discipline, printing each file as written or removed",
    options: [VERSION_ONE_REPO_OPTION],
    exits: [
      { code: 0, meaning: "the records were split, or there was nothing to split" },
      {
        code: 2,
        meaning:
          "a load failure: the records could not be read, placed or written, or Hone failed unexpectedly",
      },
    ],
  },
  [UPGRADE_SUBCOMMAND]: {
    summary:
      "move a version 1 repository to this version: write hone.config.json, the hone-records folder and the projection, check that this version reports what version 1 reported, then remove the version 1 files",
    options: [VERSION_ONE_REPO_OPTION],
    exits: [
      { code: 0, meaning: "the repository was upgraded, or held nothing to upgrade" },
      {
        code: 1,
        meaning:
          "the upgrade was refused; it changed nothing, or named each file it could not put back",
      },
      {
        code: 2,
        meaning: "a load failure: an input could not be loaded, or Hone failed unexpectedly",
      },
      {
        code: 3,
        meaning:
          "this version is in place, but some version 1 files could not be removed; delete the files printed, then commit",
      },
    ],
  },
};

export const subcommandOf = (request: {
  readonly given: string | undefined;
}): Subcommand | undefined => SUBCOMMANDS.find((subcommand) => subcommand === request.given);
