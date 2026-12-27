import type { CheckExamplesFault } from "../../../domain/rule-set/check-examples-fault.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { SOURCE_CASE_FAULT_FIELDS } from "./source-case-fault-fields.ts";

export const CHECK_EXAMPLES_FAULT_FIELDS: FailureFieldsTable<CheckExamplesFault, unknown> = {
  ...SOURCE_CASE_FAULT_FIELDS,
  "example-of-unknown-check": ({ failure }) => [
    "example",
    failure.example,
    "names",
    failure.check,
    "which has no form on this piece",
  ],
  "shared-example-without-check": ({ failure }) => [
    "example",
    failure.example,
    "names no check, and more than one check shares these examples",
  ],
  "check-without-example": ({ failure }) => [failure.list, "holds no example of", failure.check],
  "example-edition-undeclared": ({ failure }) => [
    `example ${failure.example} runs under edition ${failure.edition}, which its piece does not declare;`,
    `it declares ${failure.declared.join(", ")}`,
  ],
  "example-convention-unread": ({ failure }) => [
    "example",
    failure.example,
    "declares",
    failure.convention,
    "which its check does not read",
  ],
};
