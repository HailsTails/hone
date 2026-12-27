import type { ToolFault } from "../../../domain/runner/tool-fault.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { mapInstallRootCauseToText } from "./install-root-cause-text.ts";
import { OXLINT_FAULT_FIELDS } from "./oxlint-fault-fields.ts";
import { PIECE_FAULT_FIELDS } from "./piece-fault-fields.ts";
import { mapRefusedFieldsToLines } from "./refused-fields-text.ts";

export const TOOL_FAULT_FIELDS: FailureFieldsTable<ToolFault> = {
  unconverted: ({ failure }) => [failure.text],
  "parser-text": ({ failure }) => [failure.text],
  ...OXLINT_FAULT_FIELDS,
  "working-directory-unusable": ({ failure }) => [
    `Hone cannot resolve the working directory ${failure.path}`,
  ],
  "install-root-unresolvable": ({ failure }) => [
    `Hone could not resolve its install root from ${failure.url}:`,
    mapInstallRootCauseToText(failure),
  ],
  "piece-unreadable": ({ failure }) => [
    `the piece ${failure.pieceFile} cannot be read:`,
    failure.detail,
  ],
  "piece-unbuilt": ({ failure }) => [
    `the piece ${failure.pieceFile} cannot be built:`,
    ...mapFailureToFields({ table: PIECE_FAULT_FIELDS, wording: { failure: failure.fault } }),
  ],
  "file-outside-program": ({ failure }) => [
    `TypeScript left ${failure.file} out of the program it belongs to`,
  ],
  "check-rule-missing": ({ failure }) => [
    `the check ${failure.ruleId} runs on ESLint, but no piece of this install holds its rule`,
  ],
  "namespace-plugin-unbuilt": ({ failure }) => [
    `the ${failure.namespace} plugin cannot be built:`,
    ...mapFailureToFields({ table: PIECE_FAULT_FIELDS, wording: { failure: failure.fault } }),
  ],
  "eslint-major-unsupported": ({ failure }) => [`Hone does not run on ESLint ${failure.version}`],
  "hone-plugin-unimportable": ({ failure }) => [
    `the Hone plugin cannot be imported from ${failure.importingDirectory}`,
  ],
  "namespace-plugin-unimportable": ({ failure }) => [
    `the namespace plugin cannot be imported from ${failure.importingDirectory}`,
  ],
  "reused-rules-unimportable": ({ failure }) => [
    `the ${failure.reuses} reused rules cannot be imported from ${failure.importingDirectory}`,
  ],
  "plugin-source-unimportable": ({ failure }) => [
    `the ${failure.namespace} plugin source ${failure.source} cannot be imported from ${failure.importingDirectory}`,
  ],
  "install-manifest-unreadable": ({ failure }) => [
    `the core install's ${failure.manifest} cannot be read:`,
    failure.detail,
  ],
  "install-manifest-unparseable": ({ failure }) => [
    `the core install's ${failure.manifest} is not JSON:`,
    failure.detail.text,
  ],
  "install-manifest-unnamed": ({ failure }) => [
    `the core install's ${failure.manifest} names no package`,
  ],
  "suppressions-unparseable": ({ failure }) => [`${failure.location}:`, failure.detail.text],
  "suppressions-refused": ({ failure }) => [
    `${failure.location}:`,
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the suppressions" }),
  ],
  "suppression-outside-repository": ({ failure }) => [
    `${failure.location}:`,
    `key ${failure.key} names no file inside the repository`,
  ],
  "package-manifest-unparseable": ({ failure }) => [`${failure.file}:`, failure.detail.text],
  "package-manifest-refused": ({ failure }) => [
    `${failure.file}:`,
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the package manifest" }),
  ],
  "suppressions-location-outside-repository": ({ failure }) => [
    `script "${failure.script}" in ${failure.file} names --suppressions-location ${failure.location}, which is not a repo path`,
  ],
  "projection-unread": ({ failure }) => [`the projection at ${failure.file} was not read`],
  "projection-unwritten": ({ failure }) => [
    `the projection at ${failure.file} cannot be written:`,
    failure.detail,
  ],
  "projection-unremoved": ({ failure }) => [
    `the projection at ${failure.file} cannot be removed:`,
    failure.detail,
  ],
  "version-one-plugin-missing": ({ failure }) => [
    `the version 1 projection imports the ${failure.namespace} rules, but the projection steps gave no plugin for them`,
  ],
  "rule-enabled-twice": ({ failure }) => [
    `several checks enable the ESLint rule ${failure.namespace}/${failure.rule}`,
  ],
  "rule-without-check": ({ failure }) => [
    `the rule ${failure.ruleId} names no check of the catalogue that runs on ESLint`,
  ],
  "check-not-on-eslint": ({ failure }) => [`${failure.address} names no check that runs on ESLint`],
  "linted-outside-repository": ({ failure }) => [
    `ESLint linted ${failure.path}, which is outside the repository`,
  ],
  "inline-config-unreadable": ({ failure }) => [
    `${failure.file}:`,
    "inline configuration comments could not be read",
  ],
  "case-inline-config-unreadable": ({ failure }) => [
    `inline configuration comments could not be read in case ${failure.caseName}`,
  ],
};
