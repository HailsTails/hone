import {
  createRunLoadFailure,
  type RunLoadFailure,
  type RunLoadFailureSource,
} from "../../domain/report/run-load-failure.ts";
import type { Result } from "../../domain/result.ts";

export const mapSourceOutcomeToRunOutcome = <Value>(request: {
  readonly outcome: Result<Value, RunLoadFailureSource>;
}): Result<Value, RunLoadFailure> =>
  request.outcome.outcome === "ok"
    ? request.outcome
    : { outcome: "failed", error: createRunLoadFailure({ source: request.outcome.error }) };
