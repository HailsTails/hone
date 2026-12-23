import type { ApiLoadFailure } from "../../../domain/report/api-load-failure.ts";
import { type FailureFieldsTable, mapFailureToText } from "./failure-fields-table.ts";
import { mapRunLoadFailureToLines } from "./load-failure-lines.ts";
import { mapLoadFailureToDetail } from "./load-failure-text.ts";

const API_LOAD_FAILURE_FIELDS: FailureFieldsTable<ApiLoadFailure, unknown> = {
  "load-failed": ({ failure }) => [mapLoadFailureToDetail({ failure: failure.failure })],
  "run-load-failed": ({ failure }) => [
    mapRunLoadFailureToLines({ failure: failure.failure, upgradeCommand: undefined }).join("\n"),
  ],
};

export const mapApiLoadFailureToDetail = (request: { readonly failure: ApiLoadFailure }): string =>
  mapFailureToText({ table: API_LOAD_FAILURE_FIELDS, wording: { failure: request.failure } });
