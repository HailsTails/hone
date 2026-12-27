import type { RunnerModuleFault } from "../../../domain/runner/runner-module-fault.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { mapRefusedFieldsToLines } from "./refused-fields-text.ts";

export const RUNNER_MODULE_FAULT_FIELDS: FailureFieldsTable<RunnerModuleFault, unknown> = {
  "module-unloadable": ({ failure }) => [
    `the runner module ${failure.path} cannot be loaded:`,
    failure.detail,
  ],
  "module-refused": ({ failure }) => [
    "the runner module is refused:",
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the module" }),
  ],
};
