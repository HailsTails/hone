import type { ObservedPair } from "../../../domain/runner/check-observations.ts";
import type { RunnerOutputFault } from "../../../domain/runner/runner-output-fault.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { mapRefusedFieldsToLines } from "./refused-fields-text.ts";
import { RUNNER_MODULE_FAULT_FIELDS } from "./runner-module-fault-fields.ts";

const OBSERVED_PAIR_TEXTS: Readonly<Record<ObservedPair, string>> = {
  hit: "a hit",
  measured: "a measured pair",
  inapplicable: "an inapplicable pair",
};

const NOT_REQUESTED = "which the request did not hold";

export const RUNNER_OUTPUT_FAULT_FIELDS: FailureFieldsTable<RunnerOutputFault, unknown> = {
  ...RUNNER_MODULE_FAULT_FIELDS,
  "call-threw": ({ failure }) => ["the runner call threw or rejected:", failure.detail],
  "output-refused": ({ failure }) => [
    "what the runner returned is refused:",
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the returned value" }),
  ],
  "case-without-one-verdict": ({ failure }) => [
    `case ${failure.caseName} has no single verdict for ${failure.check}`,
  ],
  "verdict-on-unknown-case": ({ failure }) => [
    `a verdict names the unknown case ${failure.caseName} of ${failure.check}`,
  ],
  "pair-not-requested": ({ failure }) => [
    `${OBSERVED_PAIR_TEXTS[failure.observed]} names ${failure.check} in ${failure.file}, ${NOT_REQUESTED}`,
  ],
  "exception-not-requested": ({ failure }) => [
    `a native exception names ${failure.check}, ${NOT_REQUESTED}`,
  ],
  "options-off-not-requested": ({ failure }) => [
    `a tsconfig with options off names ${failure.check}, ${NOT_REQUESTED}`,
  ],
  "file-config-refused": ({ failure }) => [
    `the config ESLint resolved for ${failure.file} is refused:`,
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the config" }),
  ],
  "case-unlinted": ({ failure }) => [
    `case ${failure.caseName} was not linted as a rule source:`,
    failure.messages.map(({ text }) => text).join("; "),
  ],
};
