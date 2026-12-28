import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { PieceFault } from "../../../domain/runner/piece-fault.ts";
import type { WalkerContract } from "../../../domain/runner/walker-piece-fault.ts";
import { TEXT_FORM_REFUSALS } from "../field-refused-fields.ts";
import { mapSettingDeclarationRefusedToFields } from "./check-setting-refusal-fields.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { PIECE_DECLARATION_FAULT_FIELDS } from "./piece-declaration-fault-fields.ts";
import { mapRefusedFieldsToLines } from "./refused-fields-text.ts";

const WALKER_ANSWER_REFUSALS: { readonly [Contract in WalkerContract]: string } = {
  "module-check": "the module's check export is refused:",
  "prepared-check": "what createPreparedCheck returned is refused:",
  "per-file-check": "what createPerFileCheck returned is refused:",
  "file-check": "what createFileCheck returned is refused:",
  observers: "the observers createObservers returned are refused:",
  hits: "the hits the piece answered are refused:",
};

export const PIECE_FAULT_FIELDS: FailureFieldsTable<PieceFault> = {
  ...PIECE_DECLARATION_FAULT_FIELDS,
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
  "piece-module-unloadable": ({ failure }) => [
    `the piece module ${failure.path} cannot be loaded:`,
    failure.detail,
  ],
  "walker-answer-refused": ({ failure }) => [
    WALKER_ANSWER_REFUSALS[failure.contract],
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the answer" }),
  ],
  "typed-answer-without-types": () => [
    'a piece that answers "typed" has "types": "read" in its piece.json settings',
  ],
  "untyped-answer-with-types": ({ failure }) => [
    `a piece whose settings say "types": "read" answers "typed" or "skipped", not "${failure.answered}"`,
  ],
  "hit-outside-bindings": ({ failure }) => [
    `the piece emitted a hit for ${failure.check}, which is outside its selected bindings`,
  ],
  "settings-refused": ({ failure }) => [
    "its settings are refused:",
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the settings" }),
  ],
  "check-on-another-engine": ({ failure }) => [
    `its check ${failure.address} runs on ${failure.engine}, not on ${failure.runner}`,
  ],
  "oxlint-plugin-on-team-check": ({ failure }) => [
    `its check ${failure.address} names an Oxlint plugin, which only a check of ${TOOL_IDENTITY.name}'s own may do`,
  ],
  "oxlint-naming-options-typed": ({ failure }) => [
    `its check ${failure.address} filters naming options by type, which Oxlint's naming rule cannot do`,
  ],
  "oxlint-rule-reads-no-types": ({ failure }) => [
    `the installed Oxlint lists no type-aware rule ${failure.rule}; name one it lists, or one of ${failure.untyped.join(", ")}`,
  ],
  "root-not-absolute": () => [TEXT_FORM_REFUSALS["absolute-path"]],
  "on-another-root": () => [
    "the piece is on a different root from the repository, so the committed projection cannot import it by a relative path",
  ],
  "namespace-held-by-hone": ({ failure }) => [
    `the plugin namespace ${failure.namespace} belongs to ${TOOL_IDENTITY.name}; the rule set ${failure.ruleSet} must use ${failure.ruleSet} or ${failure.prefix}<name>`,
  ],
  "namespace-not-owned": ({ failure }) => [
    `the plugin namespace ${failure.namespace} is not owned by the rule set ${failure.ruleSet}; use ${failure.ruleSet} or ${failure.prefix}<name>`,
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
