import type { DirectoryPort } from "../../src/application/ports/file-system/directory-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import {
  createDefaultExecutionPort,
  type ExecutionEnvironment,
  type ExecutionExit,
  type ExecutionPort,
} from "../../src/infrastructure/node/process/execution-port.ts";
import { mapExecutionFailureToText } from "../../src/infrastructure/printed-report/execution-failure-text.ts";
import { mapExecutionToCommandResult } from "./command-result.ts";
import { mapOutputToCheckOutput, mapOutputToCpuTime } from "./cpu-time-line.ts";
import type { HoneCheckFailure, HoneCheckPort } from "./hone-check-port.ts";
import type { HoneCommandPort, HoneCommandStep } from "./hone-command-port.ts";
import type { OxlintLaunchPort } from "./oxlint-launch-port.ts";
import {
  mapLaunchEntriesToCount,
  NODE_OPTIONS_VARIABLE,
  OXLINT_LAUNCHES_FOLDER,
  OXLINT_LAUNCHES_VARIABLE,
} from "./oxlint-launch.ts";

const CHECK_VERDICT_STATUSES: readonly number[] = [0, 1];

const TEMPORARY_FOLDER_VARIABLES: readonly string[] = ["TMPDIR", "TEMP", "TMP"];

type CheckAdditions = {
  readonly nodeOptions: readonly string[];
  readonly variables: Readonly<Record<string, string>>;
};

const mapNodeOptionsToVariables = (request: {
  readonly ambient: string | undefined;
  readonly appended: readonly string[];
}): Readonly<Record<string, string>> =>
  request.appended.length === 0
    ? {}
    : {
        [NODE_OPTIONS_VARIABLE]: [request.ambient, ...request.appended]
          .filter((option): option is string => option !== undefined && option !== "")
          .join(" "),
      };

export const mapCheckToEnvironment = (
  request: CheckAdditions & {
    readonly ambient: ExecutionEnvironment;
    readonly temporaryFolder: AbsolutePath;
  },
): ExecutionEnvironment => ({
  ...request.ambient,
  ...Object.fromEntries(TEMPORARY_FOLDER_VARIABLES.map((name) => [name, request.temporaryFolder])),
  ...request.variables,
  ...mapNodeOptionsToVariables({
    ambient: request.ambient[NODE_OPTIONS_VARIABLE],
    appended: request.nodeOptions,
  }),
});

export const createLaunchCountAdditions = (request: {
  readonly launchesFolder: AbsolutePath;
  readonly launchReportUrl: string;
}): CheckAdditions => ({
  nodeOptions: [`--import=${request.launchReportUrl}`],
  variables: { [OXLINT_LAUNCHES_VARIABLE]: request.launchesFolder },
});

const createCheckExecutionPort = (
  request: CheckAdditions & { readonly temporaryFolder: AbsolutePath },
): ExecutionPort<"captured", "none"> =>
  createDefaultExecutionPort({
    policy: {
      executable: "node",
      environment: ({ ambient }) => mapCheckToEnvironment({ ...request, ambient }),
      timeoutMilliseconds: undefined,
      maximumOutputBytes: 256 * 1024 * 1024,
      stdout: "captured",
      replyPipe: "none",
    },
  });

export const createSampleExecutionPort = (request: {
  readonly temporaryFolder: AbsolutePath;
}): ExecutionPort<"captured", "none"> =>
  createCheckExecutionPort({ ...request, nodeOptions: [], variables: {} });

export const createLaunchCountExecutionPort = (request: {
  readonly temporaryFolder: AbsolutePath;
  readonly launchesFolder: AbsolutePath;
  readonly launchReportUrl: string;
}): ExecutionPort<"captured", "none"> =>
  createCheckExecutionPort({
    temporaryFolder: request.temporaryFolder,
    ...createLaunchCountAdditions(request),
  });

const mapCheckRunToVerdict = (request: {
  readonly run: ReturnType<ExecutionPort<"captured", "none">["run"]>;
}): Result<ExecutionExit<"captured", "none">, HoneCheckFailure> => {
  const { run } = request;
  if (run.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "check-unlaunched",
        detail: mapExecutionFailureToText({ failure: run.error }),
      },
    };
  }
  return CHECK_VERDICT_STATUSES.includes(run.value.status)
    ? run
    : {
        outcome: "failed",
        error: {
          kind: "check-exited",
          status: run.value.status,
          output: mapOutputToCheckOutput({ output: `${run.value.stdout}${run.value.stderr}` }),
        },
      };
};

const mapCheckToArguments = (request: {
  readonly command: AbsolutePath;
  readonly repo: AbsolutePath;
  readonly baseRevision: string;
}): readonly string[] => [
  request.command,
  "check",
  "--repo",
  request.repo,
  "--base-revision",
  request.baseRevision,
];

export const createHoneCheckPort = (options: {
  readonly createExecution: (request: {
    readonly temporaryFolder: AbsolutePath;
  }) => ExecutionPort<"captured", "none">;
  readonly cpuTimeReportUrl: string;
}): HoneCheckPort => ({
  run: (request) => {
    const verdict = mapCheckRunToVerdict({
      run: options.createExecution({ temporaryFolder: request.temporaryFolder }).run({
        arguments: ["--import", options.cpuTimeReportUrl, ...mapCheckToArguments(request)],
        cwd: request.repo,
      }),
    });
    if (verdict.outcome === "failed") return verdict;
    const microseconds = mapOutputToCpuTime({ output: verdict.value.stderr });
    return microseconds.outcome === "failed"
      ? { outcome: "failed", error: { kind: "cpu-time-missing" } }
      : microseconds;
  },
});

export type LaunchCountExecution = (request: {
  readonly temporaryFolder: AbsolutePath;
  readonly launchesFolder: AbsolutePath;
}) => ExecutionPort<"captured", "none">;

export const createOxlintLaunchPort = (options: {
  readonly createExecution: LaunchCountExecution;
  readonly directories: DirectoryPort;
  readonly path: Pick<PathPort, "join">;
}): OxlintLaunchPort => ({
  count: (request) => {
    const launchesFolder = absolutePathSchema.parse(
      options.path.join({ segments: [request.temporaryFolder, OXLINT_LAUNCHES_FOLDER] }),
    );
    const created = options.directories.create({ path: launchesFolder });
    if (created.outcome === "failed") {
      return {
        outcome: "failed",
        error: {
          kind: "oxlint-launches-unread",
          path: launchesFolder,
          detail: created.error.detail,
        },
      };
    }
    const verdict = mapCheckRunToVerdict({
      run: options
        .createExecution({ temporaryFolder: request.temporaryFolder, launchesFolder })
        .run({ arguments: mapCheckToArguments(request), cwd: request.repo }),
    });
    if (verdict.outcome === "failed") return verdict;
    const launches = options.directories.list({ path: launchesFolder });
    return launches.outcome === "failed"
      ? {
          outcome: "failed",
          error: {
            kind: "oxlint-launches-unread",
            path: launchesFolder,
            detail: launches.error.detail,
          },
        }
      : { outcome: "ok", value: mapLaunchEntriesToCount({ entries: launches.value }) };
  },
});

const mapStepToArguments = (request: {
  readonly step: HoneCommandStep;
  readonly repo: AbsolutePath;
}): readonly string[] => {
  const { step } = request;
  const repo = ["--repo", request.repo];
  return step.subcommand === "project"
    ? [step.subcommand, ...repo]
    : [step.subcommand, ...repo, "--base-revision", step.baseRevision];
};

export const createHoneCommandPort = (options: {
  readonly node: ExecutionPort<"captured", "none">;
}): HoneCommandPort => ({
  run: (request) => {
    const run = mapExecutionToCommandResult({
      run: options.node.run({
        arguments: [request.command, ...mapStepToArguments(request)],
        cwd: request.repo,
      }),
    });
    return run.outcome === "failed"
      ? {
          outcome: "failed",
          error: {
            kind: "hone-command-failed",
            subcommand: request.step.subcommand,
            command: run.error,
          },
        }
      : { outcome: "ok", value: null };
  },
});
