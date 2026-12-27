import type {
  AuthoriseArguments,
  BaseOptions,
  CheckArguments,
  ExplainArguments,
  ProjectArguments,
  PruneDebtArguments,
  RecordDebtArguments,
  SplitRecordsArguments,
  UpgradeArguments,
} from "../../../application/ports/command/command-arguments.ts";
import type { CommandLineFailure } from "../../../domain/command-line/command-line-failure.ts";
import type {
  CommandOption,
  Subcommand,
  SwitchOption,
  SwitchOptionName,
  ValueOption,
  ValueOptionName,
} from "../../../domain/command-line/command-options.ts";
import type { ArgumentProblem } from "../../../domain/report/argument-problem.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { ASSESSING_RUNS, FORFEITURE_ASSESSMENTS } from "../../../domain/settings/assessment.ts";
import {
  VERSION_TWO_REPORT_OUTPUTS,
  type VersionTwoReportOutput,
} from "../../../domain/settings/report-output.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { createArgumentsInvalid } from "./argument-problem.ts";
import {
  BASE_REVISION_OPTION,
  COMMANDS,
  FORFEITURE_OPTION,
  HELP_FLAGS,
  type HelpTopic,
  JSON_OPTION,
  LEAVE_OPTION,
  NAME_OPTION,
  PRE_PUSH_OPTION,
  REPO_OPTION,
  VERSION_ONE_REPO_OPTION,
  REPOINT_OPTION,
  REPORT_OUTPUT_OPTION,
  TARGET_OPTION,
  subcommandOf,
  VERSION_FLAG,
  TYPED_CHECKS_OPTION,
} from "./command-line.ts";
import { CURRENT_FOLDER } from "./repo-argument.ts";

export type Invocation =
  | { readonly kind: "run"; readonly subcommand: Subcommand; readonly arguments: readonly string[] }
  | { readonly kind: "help"; readonly topic: HelpTopic }
  | { readonly kind: "version" };

type OptionValues = ReadonlyMap<ValueOptionName, readonly string[]>;

const FLAG_MARKER = "-";

const JOINED_VALUE_MARKER = "=";

const END_OF_OPTIONS = "--";

const mapNameToOption = (request: {
  readonly subcommand: Subcommand;
  readonly given: string;
}): CommandOption | undefined =>
  COMMANDS[request.subcommand].options.find((option) => option.name === request.given);

const createUnknownArgumentProblem = (request: {
  readonly subcommand: Subcommand;
  readonly given: string;
}): ArgumentProblem => {
  if (!request.given.startsWith(FLAG_MARKER)) {
    return { kind: "argument-unexpected", ...request };
  }
  const joined = mapNameToOption({
    subcommand: request.subcommand,
    given: request.given.split(JOINED_VALUE_MARKER)[0] ?? request.given,
  });
  return joined?.takes === "value"
    ? { kind: "option-joined", option: joined, given: request.given }
    : { kind: "option-unknown", ...request };
};

type GivenOption = { readonly name: string; readonly given: string | undefined };

type GivenOptions = {
  readonly values: OptionValues;
  readonly switches: ReadonlySet<SwitchOptionName>;
};

const NO_OPTIONS: GivenOptions = { values: new Map(), switches: new Set() };

const mapWordsToOptions = (request: {
  readonly subcommand: Subcommand;
  readonly remaining: readonly string[];
}): readonly GivenOption[] => {
  const [name, ...rest] = request.remaining;
  if (name === undefined) {
    return [];
  }
  if (name === END_OF_OPTIONS) {
    return mapWordsToOptions({ ...request, remaining: rest });
  }
  if (mapNameToOption({ subcommand: request.subcommand, given: name })?.takes === "nothing") {
    return [{ name, given: undefined }, ...mapWordsToOptions({ ...request, remaining: rest })];
  }
  const [given, ...beyond] = rest;
  return [{ name, given }, ...mapWordsToOptions({ ...request, remaining: beyond })];
};

const mapSwitchToGivenOptions = (request: {
  readonly option: SwitchOption;
  readonly read: GivenOptions;
}): Result<GivenOptions, CommandLineFailure> =>
  request.read.switches.has(request.option.name)
    ? createArgumentsInvalid({ problem: { kind: "option-repeated", option: request.option } })
    : {
        outcome: "ok",
        value: {
          ...request.read,
          switches: new Set([...request.read.switches, request.option.name]),
        },
      };

const mapValueToGivenOptions = (request: {
  readonly option: ValueOption;
  readonly given: string | undefined;
  readonly read: GivenOptions;
}): Result<GivenOptions, CommandLineFailure> => {
  const { option, given, read } = request;
  if (given === undefined || given.startsWith(FLAG_MARKER)) {
    return createArgumentsInvalid({ problem: { kind: "value-missing", option } });
  }
  const earlier = read.values.get(option.name) ?? [];
  if (earlier.length > 0 && option.occurrence === "once") {
    return createArgumentsInvalid({ problem: { kind: "option-repeated", option } });
  }
  return {
    outcome: "ok",
    value: { ...read, values: new Map([...read.values, [option.name, [...earlier, given]]]) },
  };
};

const mapOptionsToGivenOptions = (request: {
  readonly subcommand: Subcommand;
  readonly remaining: readonly GivenOption[];
  readonly read: GivenOptions;
}): Result<GivenOptions, CommandLineFailure> => {
  const [first, ...rest] = request.remaining;
  if (first === undefined) {
    return { outcome: "ok", value: request.read };
  }
  const option = mapNameToOption({ subcommand: request.subcommand, given: first.name });
  if (option === undefined) {
    return createArgumentsInvalid({
      problem: createUnknownArgumentProblem({ subcommand: request.subcommand, given: first.name }),
    });
  }
  const read =
    option.takes === "nothing"
      ? mapSwitchToGivenOptions({ option, read: request.read })
      : mapValueToGivenOptions({ option, given: first.given, read: request.read });
  return read.outcome === "failed"
    ? read
    : mapOptionsToGivenOptions({ ...request, remaining: rest, read: read.value });
};

const mapArgumentsToGivenOptions = (request: {
  readonly subcommand: Subcommand;
  readonly arguments: readonly string[];
}): Result<GivenOptions, CommandLineFailure> =>
  mapOptionsToGivenOptions({
    subcommand: request.subcommand,
    remaining: mapWordsToOptions({ subcommand: request.subcommand, remaining: request.arguments }),
    read: NO_OPTIONS,
  });

const mapArgumentsToOptionValues = (request: {
  readonly subcommand: Subcommand;
  readonly arguments: readonly string[];
}): Result<OptionValues, CommandLineFailure> => {
  const given = mapArgumentsToGivenOptions(request);
  return given.outcome === "failed" ? given : { outcome: "ok", value: given.value.values };
};

const mapOptionToValue = (request: {
  readonly option: ValueOption;
  readonly values: OptionValues;
}): string | undefined => request.values.get(request.option.name)?.[0];

const mapOptionToRepoValue = (request: {
  readonly option: ValueOption;
  readonly values: OptionValues;
}): string => mapOptionToValue(request) ?? CURRENT_FOLDER;

const mapOptionToRequiredValue = (request: {
  readonly subcommand: Subcommand;
  readonly option: ValueOption;
  readonly values: OptionValues;
}): Result<string, CommandLineFailure> => {
  const given = mapOptionToValue(request);
  return given === undefined
    ? createArgumentsInvalid({
        problem: {
          kind: "option-required",
          subcommand: request.subcommand,
          option: request.option,
        },
      })
    : { outcome: "ok", value: given };
};

const mapOptionToChosenValue = <Choice extends string>(request: {
  readonly option: ValueOption;
  readonly choices: readonly Choice[];
  readonly values: OptionValues;
}): Result<Choice | undefined, CommandLineFailure> => {
  const given = mapOptionToValue(request);
  const chosen = request.choices.find((choice) => choice === given);
  if (given !== undefined && chosen === undefined) {
    return createArgumentsInvalid({
      problem: { kind: "choice-invalid", option: request.option, choices: request.choices, given },
    });
  }
  return { outcome: "ok", value: chosen };
};

const mapOptionValuesToBaseOptions = (request: {
  readonly values: OptionValues;
}): Result<BaseOptions, CommandLineFailure> => {
  const baseRevision = mapOptionToValue({ option: BASE_REVISION_OPTION, values: request.values });
  const target = mapOptionToValue({ option: TARGET_OPTION, values: request.values });
  return baseRevision !== undefined && target !== undefined
    ? createArgumentsInvalid({ problem: { kind: "target-with-base-revision" } })
    : { outcome: "ok", value: { baseRevision, target } };
};

export type ParsedCheckArguments<Output extends string> =
  | CheckArguments<Output>
  | (CheckArguments<Output> & {
      readonly prePushRemote: string;
      readonly baseRevision: undefined;
    });

type CheckChoices<Output extends string> = Pick<
  CheckArguments<Output>,
  "reportOutput" | "forfeiture" | "typedChecks"
>;

const mapValuesToCheckChoices = <Output extends string>(request: {
  readonly values: OptionValues;
  readonly reportOutputs: readonly Output[];
}): Result<CheckChoices<Output>, CommandLineFailure> => {
  const { values } = request;
  const reportOutput = mapOptionToChosenValue({
    option: REPORT_OUTPUT_OPTION,
    choices: request.reportOutputs,
    values,
  });
  if (reportOutput.outcome === "failed") {
    return reportOutput;
  }
  const forfeiture = mapOptionToChosenValue({
    option: FORFEITURE_OPTION,
    choices: FORFEITURE_ASSESSMENTS,
    values,
  });
  if (forfeiture.outcome === "failed") {
    return forfeiture;
  }
  const typedChecks = mapOptionToChosenValue({
    option: TYPED_CHECKS_OPTION,
    choices: ASSESSING_RUNS,
    values,
  });
  return typedChecks.outcome === "failed"
    ? typedChecks
    : {
        outcome: "ok",
        value: {
          reportOutput: reportOutput.value,
          forfeiture: forfeiture.value,
          typedChecks: typedChecks.value,
        },
      };
};

const mapWordsToCheckArguments = <Output extends string>(request: {
  readonly values: OptionValues;
  readonly reportOutputs: readonly Output[];
}): Result<ParsedCheckArguments<Output>, CommandLineFailure> => {
  const repo = mapOptionToRepoValue({ values: request.values, option: REPO_OPTION });
  const choices = mapValuesToCheckChoices(request);
  if (choices.outcome === "failed") {
    return choices;
  }
  const base = mapOptionValuesToBaseOptions(request);
  if (base.outcome === "failed") {
    return base;
  }
  const prePushRemote = mapOptionToValue({ option: PRE_PUSH_OPTION, values: request.values });
  if (prePushRemote !== undefined) {
    return base.value.baseRevision === undefined
      ? {
          outcome: "ok",
          value: {
            repo,
            baseRevision: undefined,
            target: base.value.target,
            prePushRemote,
            ...choices.value,
          },
        }
      : createArgumentsInvalid({ problem: { kind: "pre-push-with-base-revision" } });
  }
  return { outcome: "ok", value: { repo, ...base.value, ...choices.value } };
};

export const parseCheckArguments = <Output extends string>(request: {
  readonly arguments: readonly string[];
  readonly reportOutputs: readonly Output[];
}): Result<ParsedCheckArguments<Output>, CommandLineFailure> => {
  const values = mapArgumentsToOptionValues({ subcommand: "check", arguments: request.arguments });
  return values.outcome === "failed"
    ? values
    : mapWordsToCheckArguments({ values: values.value, reportOutputs: request.reportOutputs });
};

export const parseVersionTwoCheckArguments = (request: {
  readonly arguments: readonly string[];
}): Result<ParsedCheckArguments<VersionTwoReportOutput>, CommandLineFailure> =>
  parseCheckArguments({ arguments: request.arguments, reportOutputs: VERSION_TWO_REPORT_OUTPUTS });

const mapWordsToPruneDebtArguments = (request: {
  readonly values: OptionValues;
}): Result<PruneDebtArguments, CommandLineFailure> => {
  const repo = mapOptionToRepoValue({ values: request.values, option: REPO_OPTION });
  const forfeiture = mapOptionToChosenValue({
    option: FORFEITURE_OPTION,
    choices: FORFEITURE_ASSESSMENTS,
    values: request.values,
  });
  if (forfeiture.outcome === "failed") {
    return forfeiture;
  }
  const base = mapOptionValuesToBaseOptions(request);
  return base.outcome === "failed"
    ? base
    : { outcome: "ok", value: { repo, ...base.value, forfeiture: forfeiture.value } };
};

export const parsePruneDebtArguments = (request: {
  readonly arguments: readonly string[];
}): Result<PruneDebtArguments, CommandLineFailure> => {
  const values = mapArgumentsToOptionValues({
    subcommand: "prune-debt",
    arguments: request.arguments,
  });
  return values.outcome === "failed"
    ? values
    : mapWordsToPruneDebtArguments({ values: values.value });
};

export const parseProjectArguments = (request: {
  readonly arguments: readonly string[];
}): Result<ProjectArguments, CommandLineFailure> => {
  const values = mapArgumentsToOptionValues({
    subcommand: "project",
    arguments: request.arguments,
  });
  if (values.outcome === "failed") {
    return values;
  }
  const repo = mapOptionToRepoValue({ values: values.value, option: REPO_OPTION });
  return { outcome: "ok", value: { repo } };
};

export const parseSplitRecordsArguments = (request: {
  readonly arguments: readonly string[];
}): Result<SplitRecordsArguments, CommandLineFailure> => {
  const values = mapArgumentsToOptionValues({
    subcommand: "split-records",
    arguments: request.arguments,
  });
  if (values.outcome === "failed") {
    return values;
  }
  const repo = mapOptionToRepoValue({ values: values.value, option: VERSION_ONE_REPO_OPTION });
  return { outcome: "ok", value: { repo } };
};

export const parseUpgradeArguments = (request: {
  readonly arguments: readonly string[];
}): Result<UpgradeArguments, CommandLineFailure> => {
  const values = mapArgumentsToOptionValues({
    subcommand: "upgrade",
    arguments: request.arguments,
  });
  if (values.outcome === "failed") {
    return values;
  }
  const repo = mapOptionToRepoValue({ values: values.value, option: VERSION_ONE_REPO_OPTION });
  return { outcome: "ok", value: { repo } };
};

export const parseAuthoriseArguments = (request: {
  readonly arguments: readonly string[];
}): Result<AuthoriseArguments, CommandLineFailure> => {
  const given = mapArgumentsToGivenOptions({
    subcommand: "authorise",
    arguments: request.arguments,
  });
  if (given.outcome === "failed") {
    return given;
  }
  const repo = mapOptionToRepoValue({ values: given.value.values, option: REPO_OPTION });
  return {
    outcome: "ok",
    value: {
      repo,
      values: given.value.values,
      intent: given.value.switches.has(REPOINT_OPTION.name) ? "repoint" : "add",
    },
  };
};

export const parseExplainArguments = (request: {
  readonly arguments: readonly string[];
}): Result<ExplainArguments, CommandLineFailure> => {
  const given = mapArgumentsToGivenOptions({ subcommand: "explain", arguments: request.arguments });
  if (given.outcome === "failed") {
    return given;
  }
  const { values, switches } = given.value;
  const repo = mapOptionToRepoValue({ values, option: REPO_OPTION });
  const name = mapOptionToRequiredValue({ subcommand: "explain", values, option: NAME_OPTION });
  return name.outcome === "failed"
    ? name
    : {
        outcome: "ok",
        value: {
          repo,
          name: name.value,
          printed: switches.has(JSON_OPTION.name) ? "json" : "lines",
        },
      };
};

const GLOB_MARKER = "*";

const mapValuesToLeavePaths = (request: {
  readonly values: OptionValues;
}): Result<readonly RepoPath[], CommandLineFailure> => {
  const given = request.values.get(LEAVE_OPTION.name) ?? [];
  const parsed = given.map((path) => ({ path, parsed: repoPathSchema.safeParse(path) }));
  const refused = parsed.find((entry) => !entry.parsed.success || entry.path.includes(GLOB_MARKER));
  if (refused !== undefined) {
    return createArgumentsInvalid({
      problem: { kind: "path-invalid", option: LEAVE_OPTION, given: refused.path },
    });
  }
  return {
    outcome: "ok",
    value: parsed.flatMap((entry) => (entry.parsed.success ? [entry.parsed.data] : [])),
  };
};

const mapWordsToRecordDebtArguments = (request: {
  readonly values: OptionValues;
}): Result<RecordDebtArguments, CommandLineFailure> => {
  const repo = mapOptionToRepoValue({ values: request.values, option: REPO_OPTION });
  const base = mapOptionValuesToBaseOptions(request);
  if (base.outcome === "failed") {
    return base;
  }
  const leave = mapValuesToLeavePaths(request);
  return leave.outcome === "failed"
    ? leave
    : { outcome: "ok", value: { repo, ...base.value, leave: leave.value } };
};

export const parseRecordDebtArguments = (request: {
  readonly arguments: readonly string[];
}): Result<RecordDebtArguments, CommandLineFailure> => {
  const values = mapArgumentsToOptionValues({
    subcommand: "record-debt",
    arguments: request.arguments,
  });
  return values.outcome === "failed"
    ? values
    : mapWordsToRecordDebtArguments({ values: values.value });
};

const mapArgumentsToHelpAsked = (request: {
  readonly subcommand: Subcommand;
  readonly arguments: readonly string[];
}): "help" | "no-help" =>
  mapWordsToOptions({ subcommand: request.subcommand, remaining: request.arguments }).some(
    (option) => HELP_FLAGS.includes(option.name),
  )
    ? "help"
    : "no-help";

const mapWordToToolFlag = (request: {
  readonly given: string | undefined;
}): "help" | "version" | undefined => {
  if (request.given !== undefined && HELP_FLAGS.includes(request.given)) {
    return "help";
  }
  return request.given === VERSION_FLAG ? "version" : undefined;
};

const mapToolFlagToInvocation = (request: {
  readonly flag: "help" | "version";
  readonly given: string;
  readonly rest: readonly string[];
}): Result<Invocation, CommandLineFailure> => {
  const [after, ...beyond] = request.rest;
  if (after === undefined) {
    return {
      outcome: "ok",
      value: request.flag === "help" ? { kind: "help", topic: "tool" } : { kind: "version" },
    };
  }
  const topic =
    request.flag === "help" && beyond.length === 0 ? subcommandOf({ given: after }) : undefined;
  return topic === undefined
    ? createArgumentsInvalid({ problem: { kind: "flag-extra", flag: request.given, given: after } })
    : { outcome: "ok", value: { kind: "help", topic } };
};

export const parseInvocation = (request: {
  readonly arguments: readonly string[];
}): Result<Invocation, CommandLineFailure> => {
  const [given, ...rest] = request.arguments;
  const flag = mapWordToToolFlag({ given });
  if (flag !== undefined && given !== undefined) {
    return mapToolFlagToInvocation({ flag, given, rest });
  }
  const subcommand = subcommandOf({ given });
  if (subcommand === undefined) {
    return createArgumentsInvalid({
      problem:
        given === undefined ? { kind: "command-missing" } : { kind: "command-unknown", given },
    });
  }
  return {
    outcome: "ok",
    value:
      mapArgumentsToHelpAsked({ subcommand, arguments: rest }) === "help"
        ? { kind: "help", topic: subcommand }
        : { kind: "run", subcommand, arguments: rest },
  };
};
