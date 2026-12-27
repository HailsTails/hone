import type { ProjectionFailure } from "../../../domain/report/projection-failure.ts";
import { projectionMissingLine, projectionProblemLine } from "../projection-lines.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

const PROJECTION_FAILURE_FIELDS: FailureFieldsTable<ProjectionFailure, object> = {
  "file-unremovable": ({ failure }) => [
    failure.kind,
    failure.file,
    "could not remove the projection file:",
    failure.detail,
  ],
  "projection-stale": ({ failure }) => [
    failure.kind,
    "scope" in failure.problem
      ? projectionProblemLine({ ...failure, problem: failure.problem })
      : projectionMissingLine({ ...failure, unmeasured: failure.problem }),
  ],
};

export const mapProjectionFailureToFields = (request: {
  readonly failure: ProjectionFailure;
}): readonly string[] => mapFailureToFields({ table: PROJECTION_FAILURE_FIELDS, wording: request });
