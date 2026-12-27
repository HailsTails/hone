import type { Subcommand, ValueOption } from "../../domain/command-line/command-options.ts";
import type { ArgumentProblem } from "../../domain/report/argument-problem.ts";
import { TOOL_IDENTITY } from "../../domain/rule-set/tool-identity.ts";
import {
  AUTHORISE_OPTIONS,
  AUTHORISE_SUBCOMMAND,
  BASE_REVISION_OPTION,
  COMMANDS,
  PRE_PUSH_OPTION,
  REPO_OPTION,
  SUBCOMMANDS,
  TARGET_OPTION,
} from "../command-line/arguments/command-line.ts";

const COMMAND = TOOL_IDENTITY.command;

const listed = (request: { readonly items: readonly string[] }): string =>
  request.items.length < 2
    ? request.items.join("")
    : `${request.items.slice(0, -1).join(", ")} or ${request.items.at(-1)}`;

const conjoined = (request: { readonly items: readonly string[] }): string =>
  `${request.items.slice(0, -1).join(", ")} and ${request.items.at(-1)}`;

const optionsHelp = (request: { readonly subcommand: Subcommand }): string =>
  `run ${COMMAND} ${request.subcommand} --help for its options`;

const TOOL_HELP_POINTER = `run ${COMMAND} --help for usage`;

const commandProblemText = (request: { readonly given: string | undefined }): string =>
  request.given === undefined
    ? `${COMMAND} needs a command, ${listed({ items: SUBCOMMANDS })}; ${TOOL_HELP_POINTER}`
    : `${COMMAND} has no command ${JSON.stringify(request.given)}; its commands are ${conjoined({ items: SUBCOMMANDS })}; ${TOOL_HELP_POINTER}`;

const optionUsage = (request: { readonly option: ValueOption }): string =>
  `${request.option.name} ${request.option.value}`;

const exampleOption = (request: { readonly subcommand: Subcommand }): ValueOption =>
  COMMANDS[request.subcommand].options.flatMap((option) =>
    option.takes === "value" && option.need === "required" ? [option] : [],
  )[0] ?? REPO_OPTION;

export const mapArgumentProblemToText = (request: {
  readonly problem: ArgumentProblem;
}): string => {
  const { problem } = request;
  switch (problem.kind) {
    case "command-missing":
      return commandProblemText({ given: undefined });
    case "command-unknown":
      return commandProblemText(problem);
    case "flag-extra":
      return `${COMMAND} ${problem.flag} takes nothing after it, not ${JSON.stringify(problem.given)}; ${TOOL_HELP_POINTER}`;
    case "argument-unexpected":
      return `${COMMAND} ${problem.subcommand} takes options, not ${JSON.stringify(problem.given)} on its own; give each option and its value as two arguments, as in ${optionUsage({ option: exampleOption(problem) })}; ${optionsHelp(problem)}`;
    case "option-unknown":
      return `${COMMAND} ${problem.subcommand} has no option ${JSON.stringify(problem.given)}; ${optionsHelp(problem)}`;
    case "option-joined":
      return `give ${problem.option.name} and its value as two arguments, as in ${optionUsage(problem)}, not ${JSON.stringify(problem.given)}`;
    case "value-missing":
      return `${problem.option.name} needs a value, as in ${optionUsage(problem)}`;
    case "option-repeated":
      return `${problem.option.name} is given more than once; give it once`;
    case "option-required":
      return `${COMMAND} ${problem.subcommand} needs ${optionUsage(problem)}: ${problem.option.summary}`;
    case "choice-invalid":
      return `${problem.option.name} takes ${listed({ items: problem.choices })}, not ${JSON.stringify(problem.given)}`;
    case "repo-unresolvable":
      return `--repo ${problem.given} resolves to no absolute path`;
    case "path-invalid":
      return `${problem.option.name} takes one exact file or folder inside ${REPO_OPTION.name}, relative to it, with forward slashes and no *, not ${JSON.stringify(problem.given)}`;
    case "target-with-base-revision":
      return `give ${TARGET_OPTION.name} or ${BASE_REVISION_OPTION.name}, not both; ${TARGET_OPTION.name} measures from the branch point with HEAD, ${BASE_REVISION_OPTION.name} from the revision itself`;
    case "pre-push-with-base-revision":
      return `give ${PRE_PUSH_OPTION.name} or ${BASE_REVISION_OPTION.name}, not both; the pre-push hook resolves its own base`;
    case "pre-push-outside-hook":
      return `run ${COMMAND} check ${PRE_PUSH_OPTION.name} from the Git pre-push hook, which gives it the pushed refs`;
    case "whys-unpaired":
      return `${COMMAND} ${AUTHORISE_SUBCOMMAND} needs ${AUTHORISE_OPTIONS.why.name}, ${AUTHORISE_OPTIONS.because.name} and ${AUTHORISE_OPTIONS.evidence.name} the same number of times, one of each for every why`;
    case "file-invalid":
      return `${COMMAND} ${AUTHORISE_SUBCOMMAND} takes one file inside the repository, written relative to it, for ${AUTHORISE_OPTIONS.file.name}, not ${JSON.stringify(problem.given)}`;
    case "answers-unowned":
      return `${COMMAND} ${AUTHORISE_SUBCOMMAND} takes a symptom or check address for ${AUTHORISE_OPTIONS.answers.name}, after its rule set and a slash when a team's rule set holds it, not ${JSON.stringify(problem.given)}`;
  }
};
