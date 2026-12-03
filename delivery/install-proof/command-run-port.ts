import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createEnvironmentWithoutGitVariables } from "../../src/infrastructure/git/git-port.ts";
import {
  createDefaultExecutionPort,
  type ExecutionLaunch,
  type ExecutionPolicy,
  type ExecutionPort,
} from "../../src/infrastructure/node/process/execution-port.ts";
import type { CommandRunPort, ProofCommand } from "./install-proof-ports.ts";

export const LARGEST_PROOF_OUTPUT_BYTES = 1024 * 1024;

const PROOF_COMMAND_LAUNCHES: Readonly<Record<ProofCommand, ExecutionLaunch>> = {
  git: "direct",
  node: "direct",
  npm: "command-shim",
  pnpm: "command-shim",
};

export type ProofCommandExecutions = Readonly<
  Record<ProofCommand, ExecutionPort<"captured", "none">>
>;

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
      ? { outcome: "not-exited", detail: ran.error.detail }
      : {
          outcome: "exited",
          exitCode: ran.value.status,
          output: `${ran.value.stdout}${ran.value.stderr}`,
        };
  },
});

export const createProofCommandPolicy = (
  command: ProofCommand,
): ExecutionPolicy<"captured", "none"> => ({
  executable: command,
  launch: PROOF_COMMAND_LAUNCHES[command],
  environment: ({ ambient }) =>
    createEnvironmentWithoutGitVariables({ ambientEnvironment: ambient }),
  timeoutMilliseconds: undefined,
  maximumOutputBytes: LARGEST_PROOF_OUTPUT_BYTES,
  stdout: "captured",
  replyPipe: "none",
});

export const createDefaultCommandRunPort = (): CommandRunPort =>
  createCommandRunPort({
    executions: {
      git: createDefaultExecutionPort({ policy: createProofCommandPolicy("git") }),
      node: createDefaultExecutionPort({ policy: createProofCommandPolicy("node") }),
      npm: createDefaultExecutionPort({ policy: createProofCommandPolicy("npm") }),
      pnpm: createDefaultExecutionPort({ policy: createProofCommandPolicy("pnpm") }),
    },
  });
