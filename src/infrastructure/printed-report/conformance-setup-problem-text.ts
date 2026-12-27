import type { Result } from "../../domain/result.ts";
import type { ConformanceSetupFailure } from "../../domain/runner/conformance-setup-failure-types.ts";
import type { ConformanceSetupProblem } from "../../domain/runner/conformance-setup-problem-types.ts";
import { type FailureFieldsTable, mapFailureToText } from "./load-failures/failure-fields-table.ts";
import { mapLoadFailureToDetail } from "./load-failures/load-failure-text.ts";
import { mapTeamRuleSetFaultToText } from "./team-rule-set-fault-text.ts";

const CONFORMANCE_SETUP_PROBLEM_FIELDS: FailureFieldsTable<ConformanceSetupProblem, unknown> = {
  "address-invalid": ({ failure }) => [failure.check],
  "file-invalid": ({ failure }) => [failure.file],
  "rule-set-invalid": ({ failure }) => [mapTeamRuleSetFaultToText({ fault: failure.fault })],
  "check-missing": ({ failure }) => [mapLoadFailureToDetail({ failure: failure.failure })],
  "rule-set-unloadable": ({ failure }) => [mapLoadFailureToDetail({ failure: failure.failure })],
  "runner-unloadable": ({ failure }) => [mapLoadFailureToDetail({ failure: failure.failure })],
  "runner-refused": ({ failure }) => [
    mapLoadFailureToDetail({
      failure: { kind: "runner-failed", mechanism: failure.engine, failures: failure.failures },
    }),
  ],
};

export const mapConformanceSetupProblemToFailure = (request: {
  readonly problem: ConformanceSetupProblem;
}): ConformanceSetupFailure => ({
  kind: request.problem.kind,
  detail: mapFailureToText({
    table: CONFORMANCE_SETUP_PROBLEM_FIELDS,
    wording: { failure: request.problem },
  }),
});

export const mapSetupResultToPublished = <Value>(request: {
  readonly result: Result<Value, ConformanceSetupProblem>;
}): Result<Value, ConformanceSetupFailure> =>
  request.result.outcome === "ok"
    ? request.result
    : {
        outcome: "failed",
        error: mapConformanceSetupProblemToFailure({ problem: request.result.error }),
      };
