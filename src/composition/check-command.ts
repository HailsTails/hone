import type { CheckArguments } from "../application/ports/command/command-arguments.ts";
import type { RepositoryLocated } from "../application/ports/command/repository-located.ts";
import type { GitPrePushPort, PrePushScope } from "../application/ports/git-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import { createBranchPoint } from "../application/run/base/resolved-base.ts";
import type { VersionTwoRun, VersionTwoStages } from "../application/run/version-two-run.ts";
import type { LoadFailure } from "../domain/report/load-failure.ts";
import { runVerdictOf } from "../domain/report/report-sections.ts";
import type { AbsolutePath } from "../domain/repository/absolute-path-types.ts";
import type { Commit } from "../domain/repository/commit-types.ts";
import type { TargetRefusal } from "../domain/repository/target-refusal.ts";
import type { Result } from "../domain/result.ts";
import {
  VERSION_TWO_REPORT_OUTPUTS,
  type VersionTwoReportOutput,
} from "../domain/settings/report-output.ts";
import {
  type ParsedCheckArguments,
  parseCheckArguments,
} from "../infrastructure/command-line/arguments/command-arguments.ts";
import {
  projectCommandOf,
  pruneCommandOf,
} from "../infrastructure/command-line/arguments/tool-invocations.ts";
import { shownPathOfRepository } from "../infrastructure/command-line/installation/shown-path.ts";
import {
  type CommandOutcome,
  loadFailureOutcome,
} from "../infrastructure/command-line/outcomes/command-outcome.ts";
import { createDefaultGitPrePushPort } from "../infrastructure/git/git-port.ts";
import { readStandardInput } from "../infrastructure/node/process/standard-input.ts";
import {
  type RunReportRequest,
  renderRunReportText,
} from "../infrastructure/printed-report/run-report-text.ts";
import { versionTwoCheckOf } from "../operations/check/version-two-check-command.ts";
import { mapBaseRevisionToBaseRequest } from "./base-request.ts";
import {
  type CommandFailure,
  loadFailed,
  runFailed,
  type ToolCommand,
} from "./composed-command.ts";
import type { ToolInvocation, ToolPorts } from "./tool-ports.ts";
import {
  repositoryLocatedOf,
  stagesOverRepository,
  type VersionTwoRepositoryPorts,
} from "./version-two-repository.ts";

const SYMPTOM_PAGE_SEGMENTS: readonly string[] = ["rules", "typescript", "symptoms.md"];

type CheckCommands = { readonly projectCommand: string; readonly pruneCommand: string };

export type VersionTwoCheckRun = {
  readonly located: RepositoryLocated;
  readonly commands: CheckCommands;
  readonly run: VersionTwoRun;
};

export const checkCommandsOf = (request: {
  readonly path: PathPort;
  readonly moduleUrl: string;
  readonly repoRoot: AbsolutePath;
  readonly arguments: Pick<CheckArguments<string>, "baseRevision" | "forfeiture">;
}): Result<CheckCommands, LoadFailure> => {
  const { path, moduleUrl, repoRoot } = request;
  const projectCommand = projectCommandOf({ path, moduleUrl, repoRoot });
  if (projectCommand.outcome === "failed") {
    return projectCommand;
  }
  const pruneCommand = pruneCommandOf({
    path,
    moduleUrl,
    repoRoot,
    baseRevision: request.arguments.baseRevision,
    forfeiture: request.arguments.forfeiture,
  });
  return pruneCommand.outcome === "failed"
    ? pruneCommand
    : {
        outcome: "ok",
        value: { projectCommand: projectCommand.value, pruneCommand: pruneCommand.value },
      };
};

export const createReportPages = (request: {
  readonly ports: Pick<ToolPorts, "path" | "fileText">;
  readonly located: RepositoryLocated;
}) => {
  const { path } = request.ports;
  return {
    symptomPage: path.join({ segments: [request.located.installRoot, ...SYMPTOM_PAGE_SEGMENTS] }),
    showPage: shownPathOfRepository({ ...request.ports, ...request.located }),
  };
};

export const versionTwoReportRequestOf = (request: {
  readonly ports: Pick<ToolPorts, "path" | "fileText">;
  readonly produced: VersionTwoCheckRun;
}): RunReportRequest => {
  const { report, catalogue, content, output } = request.produced.run;
  return {
    report,
    catalogue,
    content,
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
  repositoryLocatedOf({ path: ports.path, moduleUrl: command.moduleUrl, repo: parsed.repo });

const createCommands = (
  request: CheckRequest & {
    readonly located: RepositoryLocated;
    readonly baseRevision: string | undefined;
  },
): Result<CheckCommands, CommandFailure> => {
  const { command, ports, parsed, located } = request;
  const commands = checkCommandsOf({
    path: ports.path,
    moduleUrl: command.moduleUrl,
    repoRoot: located.repoRoot,
    arguments: { baseRevision: request.baseRevision, forfeiture: parsed.forfeiture },
  });
  return commands.outcome === "failed" ? loadFailed({ failure: commands.error }) : commands;
};

type LocatedCheck = CheckRequest & { readonly located: RepositoryLocated };

const createRepositoryStages = ({ command, ports, located }: LocatedCheck): VersionTwoStages =>
  stagesOverRepository({ ports, moduleUrl: command.moduleUrl, located });

const runGivenBaseCheck = async (
  request: LocatedCheck & { readonly stages: VersionTwoStages },
): Promise<Result<VersionTwoCheckRun, CommandFailure>> => {
  const { parsed, located } = request;
  const commands = createCommands({ ...request, baseRevision: parsed.baseRevision });
  if (commands.outcome === "failed") return commands;
  const run = await versionTwoCheckOf({
    stages: request.stages,
    base: mapBaseRevisionToBaseRequest(parsed),
    arguments: parsed,
  });
  return run.outcome === "failed"
    ? runFailed({ failure: run.error, repoRoot: located.repoRoot })
    : { outcome: "ok", value: { located, commands: commands.value, run: run.value } };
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
      ? {
          outcome: "failed",
          error: {
            kind: "arguments-invalid",
            detail: "Run hone check --pre-push from the Git hook.",
          },
        }
      : parsed;
  },
  run: (request) => {
    const located = locateCheck(request);
    return located.outcome === "failed"
      ? Promise.resolve(loadFailed({ failure: located.error }))
      : runGivenBaseCheck({
          ...request,
          located: located.value,
          stages: createRepositoryStages({ ...request, located: located.value }),
        });
  },
  print: ({ ports, produced }) => ({
    code: runVerdictOf({ report: produced.run.report }) === "pass" ? 0 : 1,
    text: renderRunReportText(versionTwoReportRequestOf({ ports, produced })),
  }),
};

type CheckCommandRun =
  | { readonly kind: "given-base"; readonly checked: VersionTwoCheckRun }
  | {
      readonly kind: "pre-push";
      readonly baseRevision: Commit;
      readonly checked: VersionTwoCheckRun;
    }
  | { readonly kind: "pre-push-refused"; readonly refusal: TargetRefusal; readonly remote: string }
  | Exclude<PrePushScope, { readonly kind: "check" }>;

type PrePushCheckPorts = {
  readonly git: GitPrePushPort;
  readonly read: () => Promise<string>;
};

const mapTargetRefusalToRemedy = (request: {
  readonly refusal: TargetRefusal;
  readonly remote: string;
}): string => {
  const { refusal, remote } = request;
  switch (refusal.kind) {
    case "target-unreadable":
      return `Cannot resolve ${refusal.target}. Fetch the remote default branch and run git remote set-head ${remote} --auto, then push again.`;
    case "target-without-merge-base":
      return `Cannot find a merge base with ${refusal.target}. If this is a shallow clone, run git fetch --unshallow ${remote}, then push again.`;
  }
};

const runPrePushCheck = async (
  request: CheckRequest & { readonly located: RepositoryLocated; readonly remote: string },
): Promise<Result<CheckCommandRun, CommandFailure>> => {
  const { ports, parsed, located, remote } = request;
  const branchPoint = createBranchPoint({
    git: ports.gitCommit,
    repoRoot: located.repoRoot,
    target: `refs/remotes/${remote}/HEAD`,
  });
  if (branchPoint.outcome === "failed") {
    return {
      outcome: "ok",
      value: { kind: "pre-push-refused", refusal: branchPoint.error, remote },
    };
  }
  const baseRevision = branchPoint.value.changesSince;
  const checked = await runGivenBaseCheck({
    ...request,
    parsed: { ...parsed, baseRevision },
    stages: { ...createRepositoryStages(request), base: () => branchPoint.value },
  });
  return checked.outcome === "failed"
    ? checked
    : { outcome: "ok", value: { kind: "pre-push", baseRevision, checked: checked.value } };
};

const printPrePushRefused = (request: {
  readonly refusal: TargetRefusal;
  readonly remote: string;
}): CommandOutcome =>
  loadFailureOutcome({
    failure: { kind: "git-failed", detail: mapTargetRefusalToRemedy(request) },
  });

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
      const checked = await runGivenBaseCheck({
        ...request,
        located: located.value,
        stages: createRepositoryStages({ ...request, located: located.value }),
      });
      return checked.outcome === "failed"
        ? checked
        : { outcome: "ok", value: { kind: "given-base", checked: checked.value } };
    }
    const basis = prePush.git.resolveScope({
      repoRoot: located.value.repoRoot,
      remote: parsed.prePushRemote,
      updates: await prePush.read(),
    });
    if (basis.outcome === "failed") {
      return loadFailed({ failure: { kind: "git-failed", detail: basis.error.detail } });
    }
    if (basis.value.kind === "no-updates" || basis.value.kind === "deletions-only") {
      return { outcome: "ok", value: basis.value };
    }
    return runPrePushCheck({ ...request, located: located.value, remote: parsed.prePushRemote });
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
      case "pre-push-refused":
        return printPrePushRefused(produced);
      case "given-base":
        return VERSION_TWO_CHECK.print({ ...request, produced: produced.checked });
      case "pre-push": {
        const ordinary = VERSION_TWO_CHECK.print({ ...request, produced: produced.checked });
        return { ...ordinary, text: `pre-push base: ${produced.baseRevision}\n${ordinary.text}` };
      }
    }
  },
});

export const CHECK_COMMAND = createVersionTwoCheck({
  git: createDefaultGitPrePushPort(),
  read: readStandardInput,
});
