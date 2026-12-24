const COMMAND_PROCESSOR_SPECIAL = /([()\][%!^"`<>&|;, *?])/gu;

const COMMAND_PROCESSOR_NAME = "comspec";

const COMMAND_PROCESSOR_FALLBACK = "cmd.exe";

const COMMAND_PROCESSOR_SWITCHES = ["/d", "/s", "/c"] as const;

export type CommandShimLaunch = {
  readonly command: string;
  readonly commandArguments: readonly string[];
};

const mapTextToCaretEscaped = (text: string): string =>
  text.replace(COMMAND_PROCESSOR_SPECIAL, "^$1");

const mapArgumentToQuoted = (argument: string): string =>
  `"${argument.replace(/(\\*)"/gu, '$1$1\\"').replace(/(\\*)$/u, "$1$1")}"`;

const mapArgumentToShimText = (argument: string): string =>
  mapTextToCaretEscaped(mapTextToCaretEscaped(mapArgumentToQuoted(argument)));

const mapEnvironmentToCommandProcessor = (
  environment: Readonly<Record<string, string | undefined>>,
): string =>
  Object.entries(environment).find(
    ([name]) => name.toLowerCase() === COMMAND_PROCESSOR_NAME,
  )?.[1] ?? COMMAND_PROCESSOR_FALLBACK;

export const createCommandShimLaunch = (request: {
  readonly executable: string;
  readonly arguments: readonly string[];
  readonly environment: Readonly<Record<string, string | undefined>>;
}): CommandShimLaunch => {
  const line = [
    mapTextToCaretEscaped(request.executable),
    ...request.arguments.map(mapArgumentToShimText),
  ].join(" ");
  return {
    command: mapEnvironmentToCommandProcessor(request.environment),
    commandArguments: [...COMMAND_PROCESSOR_SWITCHES, `"${line}"`],
  };
};
