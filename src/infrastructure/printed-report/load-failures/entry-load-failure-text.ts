import type { EntryLoadFailure } from "../../../domain/report/entry-load-failure.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import { type FailureFieldsTable, mapFailureToText } from "./failure-fields-table.ts";
import { mapRunLoadFailureToLines } from "./load-failure-lines.ts";
import { mapLoadFailureToDetail, mapLoadFailureToLines } from "./load-failure-text.ts";

const ENTRY_LOAD_FAILURE_FIELDS: FailureFieldsTable<EntryLoadFailure, unknown> = {
  "load-failed": ({ failure }) => [mapLoadFailureToDetail({ failure: failure.failure })],
  "run-load-failed": ({ failure }) => [
    mapRunLoadFailureToLines({ failure: failure.failure, upgradeCommand: undefined }).join("\n"),
  ],
};

const PLUGIN_BUILD_FAILURE_FIELDS: FailureFieldsTable<EntryLoadFailure, unknown> = {
  ...ENTRY_LOAD_FAILURE_FIELDS,
  "load-failed": ({ failure }) => [mapLoadFailureToLines({ failure: failure.failure }).join("\n")],
};

export const mapEntryLoadFailureToDetail = (request: {
  readonly failure: EntryLoadFailure;
}): string =>
  mapFailureToText({ table: ENTRY_LOAD_FAILURE_FIELDS, wording: { failure: request.failure } });

export const mapPluginBuildFailureToMessage = (request: {
  readonly failure: EntryLoadFailure;
}): string =>
  `${TOOL_IDENTITY.packageName}/eslint-plugin cannot be built: ${mapFailureToText({ table: PLUGIN_BUILD_FAILURE_FIELDS, wording: { failure: request.failure } })}`;
