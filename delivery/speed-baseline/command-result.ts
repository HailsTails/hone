import type { ExecutionFailure } from "../../src/domain/process/execution-failure.ts";
import type { Result } from "../../src/domain/result.ts";
import type { ExecutionExit } from "../../src/infrastructure/node/process/execution-port.ts";
import { mapExecutionFailureToText } from "../../src/infrastructure/printed-report/execution-failure-text.ts";
import type { CommandFailure } from "./command-failure.ts";

const SUCCESSFUL_EXIT_STATUS = 0;

export const mapExecutionToCommandResult = (request: {
  readonly run: Result<ExecutionExit<"captured", "none">, ExecutionFailure>;
}): Result<ExecutionExit<"captured", "none">, CommandFailure> => {
  const { run } = request;
  if (run.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "unlaunched", detail: mapExecutionFailureToText({ failure: run.error }) },
    };
  }
  return run.value.status === SUCCESSFUL_EXIT_STATUS
    ? run
    : {
        outcome: "failed",
        error: {
          kind: "exited",
          status: run.value.status,
          output: `${run.value.stdout}${run.value.stderr}`,
        },
      };
};
