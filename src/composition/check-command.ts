import type { CheckArguments } from "../application/ports/command/command-arguments.ts";
import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import type { GitPrePushPort, PrePushScope } from "../application/ports/git-port.ts";
import { mapRunReportToExitCode } from "../application/run/run-exit-code.ts";
import type { VersionTwoRun } from "../application/run/version-two-run.ts";
import type { LoadFailure } from "../domain/command-line/load-failure.ts";
import type { BaseRequest } from "../domain/repository/base-request.ts";
import type { Result } from "../domain/result.ts";
import {
  VERSION_TWO_REPORT_OUTPUTS,
  type VersionTwoReportOutput,
} from "../domain/settings/report-output.ts";
import { createArgumentsInvalid } from "../infrastructure/command-line/arguments/argument-problem.ts";
import {
  type ParsedCheckArguments,
  parseCheckArguments,
} from "../infrastructure/command-line/arguments/command-arguments.ts";
import {
  createPruneCommand,
  createRemedyLocation,
  createRepositoryCommand,
  type RemedyLocation,
} from "../infrastructure/command-line/arguments/tool-invocations.ts";
import { shownPathOfRepository } from "../infrastructure/command-line/installation/shown-path.ts";
import { createDefaultGitPrePushPort } from "../infrastructure/git/git-port.ts";
import {
  readStandardInput,
  type StandardInput,
} from "../infrastructure/node/process/standard-input.ts";
import {
  type RunReportTextRequest,
  renderRunReportText,
} from "../infrastructure/printed-report/run-report-text.ts";
import { runVersionTwoCheck } from "../operations/check/version-two-check-command.ts";
import { createRequestedBase } from "./base-request.ts";
import {
  type CommandFailure,
  loadFailed,
  createCommandRunFailure,
  type ToolCommand,
} from "./composed-command.ts";
import type { ToolInvocation, ToolPorts } from "./tool-ports.ts";
import {
  createRepositoryLocated,
  createRepositoryStages,
  type VersionTwoRepositoryPorts,
} from "./version-two-repository.ts";

type CheckCommands = { readonly projectCommand: string; readonly pruneCommand: string };

export type VersionTwoCheckRun = {
  readonly located: RepositoryLocated;
  readonly commands: CheckCommands;
  readonly run: VersionTwoRun;
};

export const createCheckCommands = (
  request: RemedyLocation &
    Pick<CheckArguments<string>, "forfeiture"> & { readonly base: BaseRequest },
): CheckCommands => ({
  projectCommand: createRepositoryCommand({ ...request, subcommand: "project" }),
  pruneCommand: createPruneCommand(request),
});

export const createReportPages = (request: {
  readonly ports: Pick<ToolPorts, "path" | "fileText">;
  readonly located: RepositoryLocated;
}) => ({ showPage: shownPathOfRepository({ ...request.ports, ...request.located }) });

export const mapCheckRunToReportRequest = (request: {
  readonly ports: Pick<ToolPorts, "path" | "fileText">;
  readonly produced: VersionTwoCheckRun;
}): RunReportTextRequest => {
  const { report, content, engines, output, base } = request.produced.run;
  return {
    report,
    base,
    content,
    engines,
    output,
    ...createReportPages({ ports: request.ports, located: request.produced.located }),
    ...request.produced.commands,
  };
};

type CheckRequest = {
  readonly command: ToolInvocation;
  readonly ports: VersionTwoRepositoryPorts;
  readonly parsed: CheckArguments<VersionTwoReportOutput>;
};

const locateCheck = ({
  command,
  ports,
  parsed,
}: CheckRequest): Result<RepositoryLocated, LoadFailure> =>
  createRepositoryLocated({
    path: ports.path,
    moduleUrl: command.moduleUrl,
    repo: parsed.repo,
    entry: "command",
  });

type LocatedCheck = CheckRequest & { readonly located: RepositoryLocated };

const runLocatedCheck = async (
  request: LocatedCheck & { readonly fallback: BaseRequest },
): Promise<Result<VersionTwoCheckRun, CommandFailure>> => {
  const { command, ports, parsed, located } = request;
  const run = await runVersionTwoCheck({
    stages: createRepositoryStages({ ports, moduleUrl: command.moduleUrl, located }),
    requested: createRequestedBase({ options: parsed, fallback: request.fallback }),
    arguments: parsed,
  });
  if (run.outcome === "failed") {
    return createCommandRunFailure({ failure: run.error });
  }
  return {
    outcome: "ok",
    value: {
      located,
      commands: createCheckCommands({
        ...createRemedyLocation({
          path: ports.path,
          repo: parsed.repo,
          invocation: command.remedyInvocation,
        }),
        base: run.value.request,
        forfeiture: parsed.forfeiture,
      }),
      run: run.value,
    },
  };
};

const parseVersionTwoCheck = ({ arguments: given }: { readonly arguments: readonly string[] }) =>
  parseCheckArguments({ arguments: given, reportOutputs: VERSION_TWO_REPORT_OUTPUTS });

export const VERSION_TWO_CHECK: ToolCommand<
  CheckArguments<VersionTwoReportOutput>,
  VersionTwoCheckRun,
  VersionTwoRepositoryPorts
> = {
  parse: (request) => {
    const parsed = parseVersionTwoCheck(request);
    return parsed.outcome === "ok" && "prePushRemote" in parsed.value
      ? createArgumentsInvalid({ problem: { kind: "pre-push-outside-hook" } })
      : parsed;
  },
  run: (request) => {
    const located = locateCheck(request);
    return located.outcome === "failed"
      ? Promise.resolve(loadFailed({ failure: located.error }))
      : runLocatedCheck({ ...request, located: located.value, fallback: { kind: "none" } });
  },
  print: ({ ports, produced }) => ({
    code: mapRunReportToExitCode({ report: produced.run.report }),
    text: renderRunReportText(mapCheckRunToReportRequest({ ports, produced })),
  }),
};

type CheckCommandRun =
  | { readonly kind: "checked"; readonly checked: VersionTwoCheckRun }
  | Exclude<PrePushScope, { readonly kind: "check" }>;

type PrePushCheckPorts = {
  readonly git: GitPrePushPort;
  readonly read: () => Promise<StandardInput>;
};

const runCheck = async (
  request: LocatedCheck & { readonly fallback: BaseRequest },
): Promise<Result<CheckCommandRun, CommandFailure>> => {
  const checked = await runLocatedCheck(request);
  return checked.outcome === "failed"
    ? checked
    : { outcome: "ok", value: { kind: "checked", checked: checked.value } };
};

export const createVersionTwoCheck = (
  prePush: PrePushCheckPorts,
): ToolCommand<
  ParsedCheckArguments<VersionTwoReportOutput>,
  CheckCommandRun,
  VersionTwoRepositoryPorts
> => ({
  parse: parseVersionTwoCheck,
  run: async (request) => {
    const { parsed } = request;
    const located = locateCheck(request);
    if (located.outcome === "failed") return loadFailed({ failure: located.error });
    if (!("prePushRemote" in parsed)) {
      return runCheck({ ...request, located: located.value, fallback: { kind: "none" } });
    }
    const input = await prePush.read();
    if (input.kind === "terminal") {
      return loadFailed({
        failure: { kind: "arguments-invalid", problem: { kind: "pre-push-outside-hook" } },
      });
    }
    const basis = prePush.git.resolveScope({
      repoRoot: located.value.repoRoot,
      remote: parsed.prePushRemote,
      updates: input.text,
    });
    if (basis.outcome === "failed") {
      return loadFailed({
        failure: {
          kind: "git-failed",
          detail: basis.error,
        },
      });
    }
    if (basis.value.kind === "no-updates" || basis.value.kind === "deletions-only") {
      return { outcome: "ok", value: basis.value };
    }
    return runCheck({
      ...request,
      located: located.value,
      fallback: { kind: "default-branch", remote: parsed.prePushRemote },
    });
  },
  print: (request) => {
    const { produced } = request;
    switch (produced.kind) {
      case "no-updates":
        return { code: 0, text: "pre-push: no ref updates to check\nverdict: pass\n" };
      case "deletions-only":
        return {
          code: 0,
          text: "pre-push: only ref deletions, no commits to check\nverdict: pass\n",
        };
      case "checked":
        return VERSION_TWO_CHECK.print({ ...request, produced: produced.checked });
    }
  },
});

export const CHECK_COMMAND = createVersionTwoCheck({
  git: createDefaultGitPrePushPort(),
  read: readStandardInput,
});
