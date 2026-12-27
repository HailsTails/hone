import type { ExecutionFailure, ExecutionOutput } from "../../domain/process/execution-failure.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "./load-failures/failure-fields-table.ts";

const mapOutputToFields = (request: { readonly output: ExecutionOutput }): readonly string[] => {
  const stderr = request.output.stderr.trim();
  return stderr === "" ? [] : [stderr];
};

const EXECUTION_FAILURE_FIELDS: FailureFieldsTable<ExecutionFailure, unknown> = {
  "policy-invalid": ({ failure }) => [failure.parserText.text],
  "launch-failed": ({ failure }) => [
    failure.parserText.text,
    ...mapOutputToFields({ output: failure }),
  ],
  "timed-out": ({ failure }) => [
    "the process ran past its time limit",
    ...mapOutputToFields({ output: failure }),
  ],
  "output-limit-exceeded": ({ failure }) => [
    "the process wrote more output than its limit",
    ...mapOutputToFields({ output: failure }),
  ],
  terminated: ({ failure }) => [
    `the process was ended by signal ${failure.signal}`,
    ...mapOutputToFields({ output: failure }),
  ],
  "exit-unreported": ({ failure }) => [
    "the process reported no exit status or signal",
    ...mapOutputToFields({ output: failure }),
  ],
  "reply-unread": ({ failure }) => [
    "the process exited without a readable reply pipe",
    ...mapOutputToFields({ output: failure }),
  ],
  "host-failed": ({ failure }) => [
    failure.parserText.text,
    ...mapOutputToFields({ output: failure }),
  ],
};

export const mapExecutionFailureToText = (request: {
  readonly failure: ExecutionFailure;
}): string => mapFailureToFields({ table: EXECUTION_FAILURE_FIELDS, wording: request }).join("\n");
