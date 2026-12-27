import type { CommandLineFailure } from "../../../domain/command-line/command-line-failure.ts";
import type { MeasurementFault } from "../../../domain/report/measurement-fault.ts";
import { mapExecutionFailureToText } from "../execution-failure-text.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { mapRefusedFieldsToLines } from "./refused-fields-text.ts";

const ARGUMENTS_INVALID = "arguments-invalid" satisfies CommandLineFailure["kind"];

const UNEXPECTED_ERROR = "unexpected-error" satisfies CommandLineFailure["kind"];

const mapUnreadReplyToFields = (request: {
  readonly status: number;
  readonly stderr: string;
  readonly fault: string;
}): readonly string[] => {
  const stderr = request.stderr.trim();
  return [
    UNEXPECTED_ERROR,
    `the measurement reply could not be decoded (exit status ${request.status}):`,
    stderr === "" ? request.fault : `${request.fault}\nerror output: ${stderr}`,
  ];
};

export const MEASUREMENT_FAULT_FIELDS: FailureFieldsTable<MeasurementFault, unknown> = {
  "measurement-arguments-refused": ({ failure }) => [
    ARGUMENTS_INVALID,
    "the measurement's arguments are refused:",
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the arguments" }),
  ],
  "measurement-tree-unparseable": ({ failure }) => [
    ARGUMENTS_INVALID,
    "the tree is not JSON:",
    failure.detail.text,
  ],
  "measurement-tree-refused": ({ failure }) => [
    ARGUMENTS_INVALID,
    "the tree is refused:",
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the tree" }),
  ],
  "measurement-reply-unparseable": ({ failure }) =>
    mapUnreadReplyToFields({ ...failure, fault: `not JSON: ${failure.detail.text}` }),
  "measurement-reply-refused": ({ failure }) =>
    mapUnreadReplyToFields({
      ...failure,
      fault: mapRefusedFieldsToLines({ fields: failure.fields, whole: "the reply" }),
    }),
  "measurement-unfinished": ({ failure }) => [
    UNEXPECTED_ERROR,
    "the measurement process did not finish:",
    mapExecutionFailureToText({ failure: failure.failure }),
  ],
};
