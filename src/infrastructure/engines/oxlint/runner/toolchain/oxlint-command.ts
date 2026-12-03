import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createDefaultExecutionPort } from "../../../../node/process/execution-port.ts";

const executable = process.execPath;
const execution = createDefaultExecutionPort({
  policy: {
    executable,
    launch: "direct",
    environment: ({ ambient }) => ambient,
    timeoutMilliseconds: undefined,
    maximumOutputBytes: 64 * 1024 * 1024,
    stdout: "captured",
    replyPipe: "none",
  },
});

export const readOxlintLaunchPlatform = (): NodeJS.Platform => process.platform;

export const createOxlintProcessPrefix = (request: {
  readonly config: string;
  readonly options: readonly string[];
}): readonly string[] => [
  "--format=json",
  "--config",
  request.config,
  "--no-ignore",
  "--disable-nested-config",
  "--threads=1",
  ...request.options,
  "--",
];

export const measureWindowsOxlintArgument = (argument: string): number => {
  if (argument.length === 0) return 2;
  if (!/[ \t"]/u.test(argument)) return argument.length;
  const escapes = [...argument.matchAll(/\\*(?:"|$)/gu)].reduce(
    (units, [escaped]) => units + escaped.length,
    0,
  );
  return argument.length + escapes + 2;
};

export const measureWindowsOxlintPrefix = (cli: string, prefix: readonly string[]): number =>
  [executable, cli, ...prefix].reduce(
    (units, argument) => units + measureWindowsOxlintArgument(argument) + 1,
    0,
  );

export const runOxlintCommand = (request: {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly arguments: readonly string[];
}): string => {
  const executed = execution.run({
    arguments: [request.cli, ...request.arguments],
    cwd: request.folder,
  });
  if (executed.outcome === "failed") throw new Error(executed.error.detail);
  const { status, stdout, stderr } = executed.value;
  if (status !== 0 && (status !== 1 || stdout.trim() === "")) {
    throw new Error(stderr.trim() || stdout.trim() || `Oxlint exited with status ${status}`);
  }
  return stdout;
};
