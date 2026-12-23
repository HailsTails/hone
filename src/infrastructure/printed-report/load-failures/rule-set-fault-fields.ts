import { clauseAddressText } from "../../../domain/rule-set/clause-address.ts";
import type { RuleSetFault } from "../../../domain/rule-set/rule-set-fault.ts";
import { TEXT_FORM_REFUSALS } from "../field-refused-fields.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { mapRefusedFieldsToLines, WHOLE_FILE } from "./refused-fields-text.ts";
import { mapSourceCaseFaultsToLines } from "./source-case-fault-fields.ts";

export const RULE_SET_FAULT_FIELDS: FailureFieldsTable<RuleSetFault, unknown> = {
  unconverted: ({ failure }) => [failure.text],
  "clause-cases-refused": ({ failure }) => [mapSourceCaseFaultsToLines(failure)],
  "fields-refused": ({ failure }) => [
    mapRefusedFieldsToLines({ fields: failure.fields, whole: WHOLE_FILE }),
  ],
  "folder-unresolvable": ({ failure }) => [
    "the directory of rule set",
    failure.ruleSet,
    "resolves to no absolute path",
  ],
  "clause-without-piece": ({ failure }) => [
    "no piece runs",
    clauseAddressText({ address: failure.clause }),
  ],
  "clause-without-examples": ({ failure }) => [
    "no piece that runs",
    clauseAddressText({ address: failure.clause }),
    "holds its examples",
  ],
  "clause-without-forms": ({ failure }) => [
    "no piece declares the forms of",
    clauseAddressText({ address: failure.clause }),
  ],
  "path-not-in-repository": ({ failure }) => [failure.file, TEXT_FORM_REFUSALS["repo-path"]],
  "piece-module-missing": ({ failure }) => [
    "the settings of",
    failure.clause,
    "name no piece module",
  ],
  "name-without-clause": ({ failure }) => [
    failure.name,
    "names no mechanical clause of rule set",
    failure.ruleSet,
  ],
};
