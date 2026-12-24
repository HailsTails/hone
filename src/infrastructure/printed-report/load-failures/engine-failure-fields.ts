import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { mapRunnerFailureToFields } from "./runner-failure-fields.ts";
import { RUNNER_MODULE_FAULT_FIELDS } from "./runner-module-fault-fields.ts";

type EngineFailedLoad = Extract<EngineFailure, { readonly kind: "engine-failed" }>;

export type EachEngineFailure =
  | Exclude<EngineFailure, EngineFailedLoad>
  | (Omit<EngineFailedLoad, "failures"> & { readonly failure: RunnerFailure });

const ENGINE_FAILURE_FIELDS: FailureFieldsTable<EachEngineFailure, object> = {
  "engine-missing": ({ failure }) => [failure.kind, failure.engine],
  "check-missing": ({ failure }) => [failure.kind, failure.address, failure.engine],
  "engine-invalid": ({ failure }) => [
    failure.kind,
    failure.engine,
    ...mapFailureToFields({
      table: RUNNER_MODULE_FAULT_FIELDS,
      wording: { failure: failure.fault },
    }),
  ],
  "engine-failed": ({ failure }) => [
    failure.kind,
    failure.engine,
    ...mapRunnerFailureToFields({ failure: failure.failure }),
  ],
};

export const mapEngineFailureToFields = (request: {
  readonly failure: EachEngineFailure;
}): readonly string[] => mapFailureToFields({ table: ENGINE_FAILURE_FIELDS, wording: request });

export const mapEngineFailureToEachFailure = (
  failure: EngineFailure,
): readonly [EachEngineFailure, ...EachEngineFailure[]] => {
  if (failure.kind !== "engine-failed") return [failure];
  const { failures, ...engine } = failure;
  const [first, ...rest] = failures;
  return [
    { ...engine, failure: first },
    ...rest.map((each): EachEngineFailure => ({ ...engine, failure: each })),
  ];
};
