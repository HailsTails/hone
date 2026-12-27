import { LINE_BREAK } from "../../../../../domain/line-break.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { OxlintStop } from "../../../../../domain/runner/program-stop.ts";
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

export const SCOPE_ARGUMENTS = ["--disable-nested-config", "--no-error-on-unmatched-pattern"];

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

type OxlintCommand = {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly arguments: readonly string[];
};

const executeOxlint = (request: OxlintCommand) =>
  execution.run({ arguments: [request.cli, ...request.arguments], cwd: request.folder });

export const runOxlintCommand = (request: OxlintCommand): Result<string, RunnerFailure> => {
  const executed = executeOxlint(request);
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

const readFirstLine = (output: string): string =>
  output.trim().split(LINE_BREAK, 1).join("").trim();

export const runTypedOxlintProcess = (request: OxlintCommand): Result<string, OxlintStop> => {
  const executed = executeOxlint(request);
  if (executed.outcome === "failed")
    return { outcome: "failed", error: { kind: "oxlint-run-failed", failure: executed.error } };
  const { status, stdout, stderr } = executed.value;
  if (stdout.trimStart().startsWith("{")) return { outcome: "ok", value: stdout };
  const [first, ...rest] = [stderr, stdout]
    .map(readFirstLine)
    .filter((line) => line !== "")
    .map((text) => createOxlintText({ text }));
  return {
    outcome: "failed",
    error:
      first === undefined
        ? { kind: "oxlint-silent-exit", status }
        : { kind: "oxlint-said", said: [first, ...rest] },
  };
};
