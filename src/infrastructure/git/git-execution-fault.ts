import type { GitFault } from "../../domain/repository/git-fault.ts";
import type { ExecutionFailure } from "../node/process/execution-port.ts";

export const mapExecutionFailureToFault = (request: {
  readonly failure: ExecutionFailure;
}): GitFault =>
  request.failure.kind === "terminated" && request.failure.signal !== undefined
    ? { kind: "ended-by-signal", signal: request.failure.signal }
    : { kind: "unconverted", text: request.failure.detail };
