import type { RunnerOutcome } from "../../../../domain/runner/runner-failure.ts";

export const mappedOutcome = <Value, Mapped>(request: {
  readonly outcome: RunnerOutcome<Value>;
  readonly map: (okValue: Value) => Mapped;
}): RunnerOutcome<Mapped> =>
  request.outcome.outcome === "failed"
    ? request.outcome
    : { outcome: "ok", value: request.map(request.outcome.value) };
