import { mapExecutionFailureToText } from "../../src/infrastructure/printed-report/execution-failure-text.ts";
import {
  type FailureFieldsTable,
  mapFailureToText,
} from "../../src/infrastructure/printed-report/load-failures/failure-fields-table.ts";
import { quoted } from "../../src/infrastructure/printed-report/printed-text.ts";
import type { NotExitedCause, StepRun } from "./install-proof-plan.ts";

const NOT_EXITED_FIELDS: FailureFieldsTable<NotExitedCause, unknown> = {
  "directory-not-absolute": ({ failure }) => [failure.directory, "is not an absolute path"],
  "run-failed": ({ failure }) => [mapExecutionFailureToText(failure)],
};

export const mapCauseToText = (request: { readonly cause: NotExitedCause }): string =>
  mapFailureToText({ table: NOT_EXITED_FIELDS, wording: { failure: request.cause } });

export const mapRunToText = (request: { readonly run: StepRun }): string =>
  request.run.outcome === "exited"
    ? `got exit ${request.run.exitCode} and output ${quoted({ text: request.run.output })}`
    : `it did not exit: ${mapCauseToText({ cause: request.run.cause })}`;
