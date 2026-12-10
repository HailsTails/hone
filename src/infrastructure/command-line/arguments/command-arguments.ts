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
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import {
  FORFEITURE_ASSESSMENTS,
  WAIVED_CLAUSES_REPLACEMENT,
} from "../../../domain/settings/assessment.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { type ArgumentProblem, argumentsInvalid } from "./argument-problem.ts";
import {
  BASE_REVISION_OPTION,
  COMMANDS,
  type CommandOption,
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
  type Subcommand,
  TARGET_OPTION,
  subcommandOf,
  type SwitchOption,
  type SwitchOptionName,
  type ValueOption,
  type ValueOptionName,
  VERSION_FLAG,
} from "./command-line.ts";

export type Invocation =
  | { readonly kind: "run"; readonly subcommand: Subcommand; readonly arguments: readonly string[] }
  | { readonly kind: "help"; readonly topic: HelpTopic }
  | { readonly kind: "version" };

type OptionValues = ReadonlyMap<ValueOptionName, readonly string[]>;

const FLAG_MARKER = "-";

const JOINED_VALUE_MARKER = "=";

const END_OF_OPTIONS = "--";

const REMOVED_OPTIONS: ReadonlyMap<string, string> = new Map([
  ["--waived-clauses", WAIVED_CLAUSES_REPLACEMENT],
]);

const failedWith = (request: {
  readonly problem: ArgumentProblem;
}): { readonly outcome: "failed"; readonly error: LoadFailure } => argumentsInvalid(request);

const optionNamed = (request: {
  readonly subcommand: Subcommand;
  readonly given: string;
}): CommandOption | undefined =>
  COMMANDS[request.subcommand].options.find((option) => option.name === request.given);

const unknownArgumentProblem = (request: {
  readonly subcommand: Subcommand;
  readonly given: string;
}): ArgumentProblem => {
  if (!request.given.startsWith(FLAG_MARKER)) {
    return { kind: "argument-unexpected", ...request };
  }
  const joined = optionNamed({
    subcommand: request.subcommand,
    given: request.given.split(JOINED_VALUE_MARKER)[0],
  });
  return joined?.takes === "value"
    ? { kind: "option-joined", option: joined, given: request.given }
    : { kind: "option-unknown", ...request };
};

const removedOptionProblem = (request: {
  readonly arguments: readonly string[];
}): ArgumentProblem | undefined => {
  const removed = request.arguments.find((argument) => REMOVED_OPTIONS.has(argument));
  const instead = removed === undefined ? undefined : REMOVED_OPTIONS.get(removed);
  return removed === undefined || instead === undefined
    ? undefined
    : { kind: "option-removed", given: removed, instead };
};

type GivenOption = { readonly name: string; readonly given: string | undefined };

type GivenOptions = {
  readonly values: OptionValues;
  readonly switches: ReadonlySet<SwitchOptionName>;
};

const NO_OPTIONS: GivenOptions = { values: new Map(), switches: new Set() };

const readGivenOptions = (request: {
  readonly subcommand: Subcommand;
  readonly remaining: readonly string[];
}): readonly GivenOption[] => {
  const [name, ...rest] = request.remaining;
  if (name === undefined) {
    return [];
  }
  if (name === END_OF_OPTIONS) {
    return readGivenOptions({ ...request, remaining: rest });
  }
  if (optionNamed({ subcommand: request.subcommand, given: name })?.takes === "nothing") {
    return [{ name, given: undefined }, ...readGivenOptions({ ...request, remaining: rest })];
  }
  const [given, ...beyond] = rest;
  return [{ name, given }, ...readGivenOptions({ ...request, remaining: beyond })];
};

const readSwitch = (request: {
  readonly option: SwitchOption;
  readonly read: GivenOptions;
}): Result<GivenOptions, LoadFailure> =>
  request.read.switches.has(request.option.name)
    ? failedWith({ problem: { kind: "option-repeated", option: request.option } })
    : {
        outcome: "ok",
        value: {
          ...request.read,
          switches: new Set([...request.read.switches, request.option.name]),
        },
      };

const readValue = (request: {
  readonly option: ValueOption;
  readonly given: string | undefined;
  readonly read: GivenOptions;
}): Result<GivenOptions, LoadFailure> => {
  const { option, given, read } = request;
  if (given === undefined || given.startsWith(FLAG_MARKER)) {
    return failedWith({ problem: { kind: "value-missing", option } });
  }
  const earlier = read.values.get(option.name) ?? [];
  if (earlier.length > 0 && option.occurrence === "once") {
    return failedWith({ problem: { kind: "option-repeated", option } });
  }
  return {
    outcome: "ok",
    value: { ...read, values: new Map([...read.values, [option.name, [...earlier, given]]]) },
  };
};

const readOptions = (request: {
  readonly subcommand: Subcommand;
  readonly remaining: readonly GivenOption[];
  readonly read: GivenOptions;
}): Result<GivenOptions, LoadFailure> => {
  const [first, ...rest] = request.remaining;
  if (first === undefined) {
    return { outcome: "ok", value: request.read };
  }
  const option = optionNamed({ subcommand: request.subcommand, given: first.name });
  if (option === undefined) {
    return failedWith({
      problem: unknownArgumentProblem({ subcommand: request.subcommand, given: first.name }),
    });
  }
  const read =
    option.takes === "nothing"
      ? readSwitch({ option, read: request.read })
      : readValue({ option, given: first.given, read: request.read });
  return read.outcome === "failed"
    ? read
    : readOptions({ ...request, remaining: rest, read: read.value });
};

const givenOptions = (request: {
  readonly subcommand: Subcommand;
  readonly arguments: readonly string[];
}): Result<GivenOptions, LoadFailure> => {
  const removed = removedOptionProblem(request);
  if (removed !== undefined) {
    return failedWith({ problem: removed });
  }
  return readOptions({
    subcommand: request.subcommand,
    remaining: readGivenOptions({ subcommand: request.subcommand, remaining: request.arguments }),
    read: NO_OPTIONS,
  });
};

const givenOptionValues = (request: {
  readonly subcommand: Subcommand;
  readonly arguments: readonly string[];
}): Result<OptionValues, LoadFailure> => {
  const given = givenOptions(request);
  return given.outcome === "failed" ? given : { outcome: "ok", value: given.value.values };
};

const singleValue = (request: {
  readonly option: ValueOption;
  readonly values: OptionValues;
}): string | undefined => request.values.get(request.option.name)?.[0];

const requiredValue = (request: {
  readonly subcommand: Subcommand;
  readonly option: ValueOption;
  readonly values: OptionValues;
}): Result<string, LoadFailure> => {
  const given = singleValue(request);
  return given === undefined
    ? failedWith({
        problem: {
          kind: "option-required",
          subcommand: request.subcommand,
          option: request.option,
        },
      })
    : { outcome: "ok", value: given };
};

const chosenValue = <Choice extends string>(request: {
  readonly option: ValueOption;
  readonly choices: readonly Choice[];
  readonly values: OptionValues;
}): Result<Choice | undefined, LoadFailure> => {
  const given = singleValue(request);
  const chosen = request.choices.find((choice) => choice === given);
  if (given !== undefined && chosen === undefined) {
    return failedWith({
      problem: { kind: "choice-invalid", option: request.option, choices: request.choices, given },
    });
  }
  return { outcome: "ok", value: chosen };
};

const mapOptionValuesToBaseOptions = (request: {
  readonly values: OptionValues;
}): Result<BaseOptions, LoadFailure> => {
  const baseRevision = singleValue({ option: BASE_REVISION_OPTION, values: request.values });
  const target = singleValue({ option: TARGET_OPTION, values: request.values });
  return baseRevision !== undefined && target !== undefined
    ? {
        outcome: "failed",
        error: {
          kind: "arguments-invalid",
          detail: `Give ${TARGET_OPTION.name} or ${BASE_REVISION_OPTION.name}, not both. ${TARGET_OPTION.name} measures from the branch point with HEAD; ${BASE_REVISION_OPTION.name} from the revision itself.`,
        },
      }
    : { outcome: "ok", value: { baseRevision, target } };
};

export type ParsedCheckArguments<Output extends string> =
  | CheckArguments<Output>
  | (CheckArguments<Output> & {
      readonly prePushRemote: string;
      readonly baseRevision: undefined;
    });

const mapWordsToCheckArguments = <Output extends string>(request: {
  readonly values: OptionValues;
  readonly reportOutputs: readonly Output[];
}): Result<ParsedCheckArguments<Output>, LoadFailure> => {
  const repo = requiredValue({ subcommand: "check", values: request.values, option: REPO_OPTION });
  if (repo.outcome === "failed") {
    return repo;
  }
  const reportOutput = chosenValue({
    option: REPORT_OUTPUT_OPTION,
    choices: request.reportOutputs,
    values: request.values,
  });
  if (reportOutput.outcome === "failed") {
    return reportOutput;
  }
  const forfeiture = chosenValue({
    option: FORFEITURE_OPTION,
    choices: FORFEITURE_ASSESSMENTS,
    values: request.values,
  });
  if (forfeiture.outcome === "failed") {
    return forfeiture;
  }
  const base = mapOptionValuesToBaseOptions(request);
  if (base.outcome === "failed") {
    return base;
  }
  const prePushRemote = singleValue({ option: PRE_PUSH_OPTION, values: request.values });
  if (prePushRemote !== undefined) {
    return base.value.baseRevision === undefined
      ? {
          outcome: "ok",
          value: {
            repo: repo.value,
            baseRevision: undefined,
            target: base.value.target,
            prePushRemote,
            reportOutput: reportOutput.value,
            forfeiture: forfeiture.value,
          },
        }
      : {
          outcome: "failed",
          error: {
            kind: "arguments-invalid",
            detail: `Give ${PRE_PUSH_OPTION.name} or ${BASE_REVISION_OPTION.name}. The pre-push hook resolves its own base.`,
          },
        };
  }
  return {
    outcome: "ok",
    value: {
      repo: repo.value,
      ...base.value,
      reportOutput: reportOutput.value,
      forfeiture: forfeiture.value,
    },
  };
};

export const parseCheckArguments = <Output extends string>(request: {
  readonly arguments: readonly string[];
  readonly reportOutputs: readonly Output[];
}): Result<ParsedCheckArguments<Output>, LoadFailure> => {
  const values = givenOptionValues({ subcommand: "check", arguments: request.arguments });
  return values.outcome === "failed"
    ? values
    : mapWordsToCheckArguments({ values: values.value, reportOutputs: request.reportOutputs });
};

const mapWordsToPruneDebtArguments = (request: {
  readonly values: OptionValues;
}): Result<PruneDebtArguments, LoadFailure> => {
  const repo = requiredValue({
    subcommand: "prune-debt",
    values: request.values,
    option: REPO_OPTION,
  });
  if (repo.outcome === "failed") {
    return repo;
  }
  const forfeiture = chosenValue({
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
    : { outcome: "ok", value: { repo: repo.value, ...base.value, forfeiture: forfeiture.value } };
};

export const parsePruneDebtArguments = (request: {
  readonly arguments: readonly string[];
}): Result<PruneDebtArguments, LoadFailure> => {
  const values = givenOptionValues({ subcommand: "prune-debt", arguments: request.arguments });
  return values.outcome === "failed"
    ? values
    : mapWordsToPruneDebtArguments({ values: values.value });
};

export const parseProjectArguments = (request: {
  readonly arguments: readonly string[];
}): Result<ProjectArguments, LoadFailure> => {
  const values = givenOptionValues({ subcommand: "project", arguments: request.arguments });
  if (values.outcome === "failed") {
    return values;
  }
  const repo = requiredValue({ subcommand: "project", values: values.value, option: REPO_OPTION });
  return repo.outcome === "failed" ? repo : { outcome: "ok", value: { repo: repo.value } };
};

export const parseSplitRecordsArguments = (request: {
  readonly arguments: readonly string[];
}): Result<SplitRecordsArguments, LoadFailure> => {
  const values = givenOptionValues({ subcommand: "split-records", arguments: request.arguments });
  if (values.outcome === "failed") {
    return values;
  }
  const repo = requiredValue({
    subcommand: "split-records",
    values: values.value,
    option: VERSION_ONE_REPO_OPTION,
  });
  return repo.outcome === "failed" ? repo : { outcome: "ok", value: { repo: repo.value } };
};

export const parseUpgradeArguments = (request: {
  readonly arguments: readonly string[];
}): Result<UpgradeArguments, LoadFailure> => {
  const values = givenOptionValues({ subcommand: "upgrade", arguments: request.arguments });
  if (values.outcome === "failed") {
    return values;
  }
  const repo = requiredValue({
    subcommand: "upgrade",
    values: values.value,
    option: VERSION_ONE_REPO_OPTION,
  });
  return repo.outcome === "failed" ? repo : { outcome: "ok", value: { repo: repo.value } };
};

export const parseAuthoriseArguments = (request: {
  readonly arguments: readonly string[];
}): Result<AuthoriseArguments, LoadFailure> => {
  const given = givenOptions({ subcommand: "authorise", arguments: request.arguments });
  if (given.outcome === "failed") {
    return given;
  }
  const repo = requiredValue({
    subcommand: "authorise",
    values: given.value.values,
    option: REPO_OPTION,
  });
  return repo.outcome === "failed"
    ? repo
    : {
        outcome: "ok",
        value: {
          repo: repo.value,
          values: given.value.values,
          intent: given.value.switches.has(REPOINT_OPTION.name) ? "repoint" : "add",
        },
      };
};

export const parseExplainArguments = (request: {
  readonly arguments: readonly string[];
}): Result<ExplainArguments, LoadFailure> => {
  const given = givenOptions({ subcommand: "explain", arguments: request.arguments });
  if (given.outcome === "failed") {
    return given;
  }
  const { values, switches } = given.value;
  const repo = requiredValue({ subcommand: "explain", values, option: REPO_OPTION });
  if (repo.outcome === "failed") {
    return repo;
  }
  const name = requiredValue({ subcommand: "explain", values, option: NAME_OPTION });
  return name.outcome === "failed"
    ? name
    : {
        outcome: "ok",
        value: {
          repo: repo.value,
          name: name.value,
          printed: switches.has(JSON_OPTION.name) ? "json" : "lines",
        },
      };
};

const GLOB_MARKER = "*";

const leavePaths = (request: {
  readonly values: OptionValues;
}): Result<readonly RepoPath[], LoadFailure> => {
  const given = request.values.get(LEAVE_OPTION.name) ?? [];
  const parsed = given.map((path) => ({ path, parsed: repoPathSchema.safeParse(path) }));
  const refused = parsed.find((entry) => !entry.parsed.success || entry.path.includes(GLOB_MARKER));
  if (refused !== undefined) {
    return failedWith({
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
}): Result<RecordDebtArguments, LoadFailure> => {
  const repo = requiredValue({
    subcommand: "record-debt",
    values: request.values,
    option: REPO_OPTION,
  });
  if (repo.outcome === "failed") {
    return repo;
  }
  const base = mapOptionValuesToBaseOptions(request);
  if (base.outcome === "failed") {
    return base;
  }
  const leave = leavePaths(request);
  return leave.outcome === "failed"
    ? leave
    : { outcome: "ok", value: { repo: repo.value, ...base.value, leave: leave.value } };
};

export const parseRecordDebtArguments = (request: {
  readonly arguments: readonly string[];
}): Result<RecordDebtArguments, LoadFailure> => {
  const values = givenOptionValues({ subcommand: "record-debt", arguments: request.arguments });
  return values.outcome === "failed"
    ? values
    : mapWordsToRecordDebtArguments({ values: values.value });
};

const asksForHelp = (request: {
  readonly subcommand: Subcommand;
  readonly arguments: readonly string[];
}): "help" | "no-help" =>
  readGivenOptions({ subcommand: request.subcommand, remaining: request.arguments }).some(
    (option) => HELP_FLAGS.includes(option.name),
  )
    ? "help"
    : "no-help";

const toolFlagOf = (request: {
  readonly given: string | undefined;
}): "help" | "version" | undefined => {
  if (request.given !== undefined && HELP_FLAGS.includes(request.given)) {
    return "help";
  }
  return request.given === VERSION_FLAG ? "version" : undefined;
};

const toolFlagInvocation = (request: {
  readonly flag: "help" | "version";
  readonly given: string;
  readonly rest: readonly string[];
}): Result<Invocation, LoadFailure> => {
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
    ? failedWith({ problem: { kind: "flag-extra", flag: request.given, given: after } })
    : { outcome: "ok", value: { kind: "help", topic } };
};

export const parseInvocation = (request: {
  readonly arguments: readonly string[];
}): Result<Invocation, LoadFailure> => {
  const [given, ...rest] = request.arguments;
  const flag = toolFlagOf({ given });
  if (flag !== undefined && given !== undefined) {
    return toolFlagInvocation({ flag, given, rest });
  }
  const subcommand = subcommandOf({ given });
  if (subcommand === undefined) {
    return failedWith({
      problem:
        given === undefined ? { kind: "command-missing" } : { kind: "command-unknown", given },
    });
  }
  return {
    outcome: "ok",
    value:
      asksForHelp({ subcommand, arguments: rest }) === "help"
        ? { kind: "help", topic: subcommand }
        : { kind: "run", subcommand, arguments: rest },
  };
};
