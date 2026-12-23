import type { CommandLineFailure } from "../../../domain/command-line/command-line-failure.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import { mapArgumentProblemToText } from "../argument-problem-text.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { mapInstallRootCauseToText } from "./install-root-cause-text.ts";

const COMMAND_LINE_FAILURE_FIELDS: FailureFieldsTable<CommandLineFailure, object> = {
  "arguments-invalid": ({ failure }) => [failure.kind, mapArgumentProblemToText(failure)],
  "install-root-unresolvable": ({ failure }) => [
    failure.kind,
    failure.url,
    mapInstallRootCauseToText(failure),
  ],
  "not-ready-yet": ({ failure }) => [
    failure.kind,
    `${failure.what.command}:`,
    `this release runs ${failure.what.command} on version 1 files only, and this repository holds ${SETTINGS_FILE_NAME}`,
  ],
  "unexpected-error": ({ failure }) => [failure.kind, failure.detail],
};

export const mapCommandLineFailureToFields = (request: {
  readonly failure: CommandLineFailure;
}): readonly string[] =>
  mapFailureToFields({ table: COMMAND_LINE_FAILURE_FIELDS, wording: request });
