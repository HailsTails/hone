import type { RunnerOutputFault } from "../../../domain/runner/runner-output-fault.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { mapRefusedFieldsToLines } from "./refused-fields-text.ts";

export const RUNNER_OUTPUT_FAULT_FIELDS: FailureFieldsTable<RunnerOutputFault, unknown> = {
  unconverted: ({ failure }) => [failure.text],
  "file-config-refused": ({ failure }) => [
    `the config ESLint resolved for ${failure.file} is refused:`,
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the config" }),
  ],
  "case-unlinted": ({ failure }) => [
    `case ${failure.caseName} was not linted as a rule source:`,
    failure.messages.map(({ text }) => text).join("; "),
  ],
};
