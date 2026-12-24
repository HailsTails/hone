import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { mapRunnerFailureToFields } from "./runner-failure-fields.ts";

type EngineFailedLoad = Extract<EngineFailure, { readonly kind: "engine-failed" }>;

export type EachEngineFailure =
  | Exclude<EngineFailure, EngineFailedLoad>
  | (Omit<EngineFailedLoad, "failures"> & { readonly failure: RunnerFailure });

const ENGINE_FAILURE_FIELDS: FailureFieldsTable<EachEngineFailure, object> = {
  "engine-missing": ({ failure }) => [failure.kind, failure.engine],
  "engine-invalid": ({ failure }) => [failure.kind, failure.engine, failure.detail],
  "engine-failed": ({ failure }) => [
    failure.kind,
    failure.engine,
    ...mapRunnerFailureToFields({ failure: failure.failure }),
  ],
};

export const mapEngineFailureToFields = (request: {
  readonly failure: EachEngineFailure;
}): readonly string[] => mapFailureToFields({ table: ENGINE_FAILURE_FIELDS, wording: request });
