import type { OxlintFault } from "../../../domain/runner/oxlint-fault.ts";
import type { OxlintOutput } from "../../../domain/runner/runner-result-types.ts";
import { mapExecutionFailureToText } from "../execution-failure-text.ts";
import { mapTemporaryDirectoryFailureToText } from "../temporary-directory-failure-text.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { mapRefusedFieldsToLines } from "./refused-fields-text.ts";

const EMPTY_OUTPUT_TEXT = {
  diagnostics: "Oxlint returned no diagnostic output",
  configuration: "Oxlint printed no configuration",
  rules: "Oxlint listed no rules",
} satisfies Record<OxlintOutput, string>;

const REFUSED_OUTPUT_TEXT = {
  diagnostics: "Oxlint's diagnostic output is refused:",
  configuration: "the configuration Oxlint printed is refused:",
  rules: "the rule list Oxlint printed is refused:",
} satisfies Record<OxlintOutput, string>;

export const OXLINT_FAULT_FIELDS: FailureFieldsTable<OxlintFault> = {
  "oxlint-config-not-tracked": ({ failure }) => [
    `Track the Oxlint configuration at ${failure.file} before running Hone`,
  ],
  "oxlint-configs-share-folder": ({ failure }) => [
    `More than one Oxlint config governs ${failure.folder}`,
  ],
  "oxlint-scope-outside-repository": ({ failure }) => [`Invalid Oxlint scope path ${failure.path}`],
  "oxlint-run-failed": ({ failure }) => [mapExecutionFailureToText({ failure: failure.failure })],
  "oxlint-silent-exit": ({ failure }) => [`Oxlint exited with status ${failure.status}`],
  "oxlint-output-empty": ({ failure }) => [EMPTY_OUTPUT_TEXT[failure.output]],
  "oxlint-output-refused": ({ failure }) => [
    REFUSED_OUTPUT_TEXT[failure.output],
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the output" }),
  ],
  "oxlint-message-unplaced": ({ failure }) => [`${failure.file}:`, failure.message.text],
  "oxlint-directive-unknown": ({ failure }) => [
    `${failure.file}:`,
    "Oxlint reported an unknown directive",
  ],
  "oxlint-finding-unrequested": () => ["Oxlint reported a finding in an unrequested file"],
  "oxlint-disable-unrequested": ({ failure }) => [
    `Oxlint reported a disable in an unrequested file: ${failure.files.join(", ")}`,
  ],
  "oxlint-request-unmeasured": () => ["Oxlint did not measure the requested files and rules"],
  "oxlint-listed-files-unlinted": () => [
    "Oxlint did not lint the files listed by its configuration",
  ],
  "oxlint-selected-rules-unmeasured": () => ["Oxlint did not measure the selected Hone rules"],
  "oxlint-typed-rules-unmeasured": () => [
    "Oxlint did not measure the files and rules that need types",
  ],
  "oxlint-tsconfigs-unread": ({ failure }) => [
    "TypeScript stopped while reading the tsconfig files:",
    failure.detail,
  ],
  "oxlint-workspace-file-unwritten": ({ failure }) => [
    `${failure.path} cannot be written:`,
    failure.detail,
  ],
  "oxlint-workspace-folder-uncreated": ({ failure }) => [
    `the folder ${failure.path} cannot be created:`,
    failure.detail,
  ],
  "temporary-directory-failed": ({ failure }) => [
    mapTemporaryDirectoryFailureToText({ failure: failure.failure }),
  ],
};
