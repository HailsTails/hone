import type { Result } from "../result.ts";
import type { RunnerFailure, RunnerFailures, RunnerOutcome } from "./runner-failure-types.ts";
import type { RunnerOutputFault } from "./runner-output-fault.ts";
import type { ToolFault } from "./tool-fault.ts";

export type {
  FoundPeer,
  PeerKind,
  PieceOnOldNames,
  RenamedMember,
  RunnerFailure,
  RunnerFailures,
  RunnerOutcome,
  UnavailablePeer,
  UnavailablePeers,
} from "./runner-failure-types.ts";

export const createInvalidOutputFailure = (request: {
  readonly fault: RunnerOutputFault;
}): { readonly outcome: "failed"; readonly error: RunnerFailure } => ({
  outcome: "failed",
  error: { kind: "runner-invalid-output", detail: request.fault },
});

export const createToolFailure = (request: {
  readonly fault: ToolFault;
}): { readonly outcome: "failed"; readonly error: RunnerFailure } => ({
  outcome: "failed",
  error: { kind: "tool-failed", detail: request.fault },
});

const thrownMessage = (request: { readonly thrown: unknown }): string =>
  request.thrown instanceof Error ? request.thrown.message : String(request.thrown);

export const createRejectedCallFailure = (request: {
  readonly thrown: unknown;
}): { readonly outcome: "failed"; readonly error: RunnerFailure } =>
  createInvalidOutputFailure({ fault: { kind: "call-threw", detail: thrownMessage(request) } });

export const mapFailureToFailures = <Value>(
  single: RunnerOutcome<Value>,
): Result<Value, RunnerFailures> =>
  single.outcome === "failed" ? { outcome: "failed", error: [single.error] } : single;
