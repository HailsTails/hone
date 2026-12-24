import type { SharedLoadFailure } from "../../../domain/report/run-load-failure.ts";
import { projectionMissingLine, projectionProblemLine } from "../run-state-lines.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { MEASUREMENT_FAULT_FIELDS } from "./measurement-fault-fields.ts";

const ENGINE_NOT_ALLOWED = "engine-not-allowed";

const CHECK_MISSING = "check-missing";

const SHARED_LOAD_FAILURE_FIELDS: FailureFieldsTable<SharedLoadFailure, object> = {
  ...MEASUREMENT_FAULT_FIELDS,
  "file-unremovable": ({ failure }) => [
    failure.kind,
    failure.file,
    "could not remove the projection file:",
    failure.detail,
  ],
  "mechanism-not-allowed": ({ failure }) => [
    ENGINE_NOT_ALLOWED,
    failure.address,
    `${failure.mechanism}:`,
    "the rule set does not run that check on that engine, though its catalogue says it does; list the check with an engine its rule set runs it on, or correct the rule set",
  ],
  "piece-missing": ({ failure }) => [CHECK_MISSING, failure.address, failure.mechanism],
  "projection-stale": ({ failure }) => [
    failure.kind,
    "scope" in failure.problem
      ? projectionProblemLine({ ...failure, problem: failure.problem })
      : projectionMissingLine({ ...failure, unmeasured: failure.problem }),
  ],
};

export const mapSharedLoadFailureToFields = (request: {
  readonly failure: SharedLoadFailure;
}): readonly string[] =>
  mapFailureToFields({ table: SHARED_LOAD_FAILURE_FIELDS, wording: request });
