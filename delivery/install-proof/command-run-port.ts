import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createEnvironmentWithoutGitVariables } from "../../src/infrastructure/git/git-port.ts";
import {
  createHostExecutionPort,
  type ExecutionLaunch,
  type ExecutionPolicy,
  type ExecutionPort,
} from "../../src/infrastructure/node/process/execution-port.ts";
import { mapExecutionFailureToText } from "../../src/infrastructure/printed-report/execution-failure-text.ts";
import type { StepRun } from "./install-proof-plan.ts";

export const LARGEST_PROOF_OUTPUT_BYTES = 1024 * 1024;

export type ProofCommand = "git" | "npm" | "pnpm" | "node";

export type CommandRunPort = {
  readonly run: (request: {
    readonly command: ProofCommand;
    readonly arguments: readonly string[];
    readonly directory: string;
  }) => StepRun;
};

type ProofExecution = ExecutionPort<"captured", "none">;

export type ProofCommandExecutions = Readonly<Record<ProofCommand, ProofExecution>>;

export const createCommandRunPort = (options: {
  readonly executions: ProofCommandExecutions;
}): CommandRunPort => ({
  run: (request) => {
    const directory = absolutePathSchema.safeParse(request.directory);
    if (!directory.success) {
      return { outcome: "not-exited", detail: `${request.directory} is not an absolute path` };
    }
    const ran = options.executions[request.command].run({
      arguments: request.arguments,
      cwd: directory.data,
    });
    return ran.outcome === "failed"
      ? { outcome: "not-exited", detail: mapExecutionFailureToText({ failure: ran.error }) }
      : {
          outcome: "exited",
          exitCode: ran.value.status,
          output: `${ran.value.stdout}${ran.value.stderr}`,
        };
  },
});

export const createProofCommandPolicy = (request: {
  readonly executable: string;
}): ExecutionPolicy<"captured", "none"> => ({
  executable: request.executable,
  environment: ({ ambient }) =>
    createEnvironmentWithoutGitVariables({ ambientEnvironment: ambient }),
  timeoutMilliseconds: undefined,
  maximumOutputBytes: LARGEST_PROOF_OUTPUT_BYTES,
  stdout: "captured",
  replyPipe: "none",
});

type ProofCommandHost = { readonly executable: string; readonly launch: ExecutionLaunch };

export const createProofCommandExecutions = (request: {
  readonly nodeExecutable: string;
  readonly createExecution: (host: ProofCommandHost) => ProofExecution;
}): ProofCommandExecutions => ({
  git: request.createExecution({ executable: "git", launch: "direct" }),
  node: request.createExecution({ executable: request.nodeExecutable, launch: "direct" }),
  npm: request.createExecution({ executable: "npm", launch: "command-shim" }),
  pnpm: request.createExecution({ executable: "pnpm", launch: "command-shim" }),
});

export const createDefaultCommandRunPort = (): CommandRunPort =>
  createCommandRunPort({
    executions: createProofCommandExecutions({
      nodeExecutable: process.execPath,
      createExecution: ({ executable, launch }) =>
        createHostExecutionPort({ policy: createProofCommandPolicy({ executable }), launch }),
    }),
  });
