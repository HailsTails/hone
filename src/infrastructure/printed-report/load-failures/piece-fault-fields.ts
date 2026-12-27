import type { PieceFault } from "../../../domain/runner/piece-fault.ts";
import { TEXT_FORM_REFUSALS } from "../field-refused-fields.ts";
import { mapSettingDeclarationRefusedToFields } from "./check-setting-refusal-fields.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { mapRefusedFieldsToLines } from "./refused-fields-text.ts";

export const PIECE_FAULT_FIELDS: FailureFieldsTable<PieceFault, unknown> = {
  "piece-text": ({ failure }) => [failure.text],
  "parser-text": ({ failure }) => [failure.text],
  unconverted: ({ failure }) => [failure.text],
  "setting-declaration-refused": ({ failure }) =>
    mapSettingDeclarationRefusedToFields({ refused: failure }),
  "plugin-unloadable": ({ failure }) => [
    `the plugin module ${failure.path} cannot be loaded:`,
    failure.detail,
  ],
  "plugin-invalid": ({ failure }) => [
    `the plugin module ${failure.path} is not an ESLint plugin:`,
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the module" }),
  ],
  "settings-refused": ({ failure }) => [
    "its settings are refused:",
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the settings" }),
  ],
  "check-on-another-engine": ({ failure }) => [
    `its check ${failure.address} runs on ${failure.engine}, not on ${failure.runner}`,
  ],
  "root-not-absolute": () => [TEXT_FORM_REFUSALS["absolute-path"]],
  "on-another-root": () => [
    "the piece is on a different root from the repository, so the committed projection cannot import it by a relative path",
  ],
  "namespace-reserved": ({ failure }) => [
    `the plugin namespace ${failure.namespace} is reserved for Hone's own rules`,
  ],
  "rule-selected-twice": ({ failure }) => [
    `the rule ${failure.namespace}/${failure.rule} is already selected from another piece`,
  ],
  "piece-rule-missing": ({ failure }) => [
    `it runs the rule ${failure.rule}, which its plugin module does not hold`,
  ],
  "rule-missing": ({ failure }) => [
    `the reused rule ${failure.rule} is not one ${failure.reuses} holds`,
  ],
  "source-unread": ({ failure }) => [
    `the reused rule ${failure.rule} needs ${failure.reuses}, which this run did not read`,
  ],
  "rule-needs-types": ({ failure }) => [
    `the reused rule ${failure.rule} needs type information, which the eslint engine does not give a rule; if Oxlint has the rule, run the check on the oxlint engine`,
  ],
};
