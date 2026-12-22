import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { mapRunnerFailureToFields } from "./runner-failure-fields.ts";

const ENGINE_FAILURE_FIELDS: FailureFieldsTable<EngineFailure, object> = {
  "engine-missing": ({ failure }) => [failure.kind, failure.engine],
  "engine-invalid": ({ failure }) => [failure.kind, failure.engine, failure.detail],
  "engine-failed": ({ failure }) => [
    failure.kind,
    failure.engine,
    ...failure.failures.flatMap((each) => mapRunnerFailureToFields({ failure: each })),
  ],
};

export const mapEngineFailureToFields = (request: {
  readonly failure: EngineFailure;
}): readonly string[] => mapFailureToFields({ table: ENGINE_FAILURE_FIELDS, wording: request });
