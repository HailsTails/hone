import type { EslintPluginFailure } from "../../../domain/report/eslint-plugin-failure.ts";
import { type FailureFieldsTable, mapFailureToText } from "./failure-fields-table.ts";
import { mapRunLoadFailureToLines } from "./load-failure-lines.ts";
import { mapLoadFailureToText } from "./load-failure-text.ts";

const ESLINT_PLUGIN_FAILURE_FIELDS: FailureFieldsTable<EslintPluginFailure, unknown> = {
  "load-failed": ({ failure }) => [mapLoadFailureToText({ failure: failure.failure })],
  "run-load-failed": ({ failure }) => [
    mapRunLoadFailureToLines({ failure: failure.failure, upgradeCommand: undefined }).join("\n"),
  ],
};

export const mapEslintPluginFailureToText = (request: {
  readonly failure: EslintPluginFailure;
}): string =>
  mapFailureToText({ table: ESLINT_PLUGIN_FAILURE_FIELDS, wording: { failure: request.failure } });
