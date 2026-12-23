import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import { createDefaultExecutionPort } from "../../../../node/process/execution-port.ts";
import { createOxlintText } from "./oxlint-text.ts";

const executable = process.execPath;
const execution = createDefaultExecutionPort({
  policy: {
    executable,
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

const POSIX_ARGUMENT_OVERHEAD = 9;

export const measurePosixOxlintArgument = (argument: string): number =>
  Buffer.byteLength(argument) + POSIX_ARGUMENT_OVERHEAD;

export const runOxlintCommand = (request: {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly arguments: readonly string[];
}): Result<string, RunnerFailure> => {
  const executed = execution.run({
    arguments: [request.cli, ...request.arguments],
    cwd: request.folder,
  });
  if (executed.outcome === "failed")
    return createToolFailure({ fault: { kind: "oxlint-run-failed", failure: executed.error } });
  const { status, stdout, stderr } = executed.value;
  if (status === 0 || (status === 1 && stdout.trim() !== ""))
    return { outcome: "ok", value: stdout };
  const text = stderr.trim() || stdout.trim();
  return createToolFailure({
    fault: text === "" ? { kind: "oxlint-silent-exit", status } : createOxlintText({ text }),
  });
};
