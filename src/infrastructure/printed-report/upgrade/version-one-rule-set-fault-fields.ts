import { clauseAddressText } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type {
  ClauseWithoutForms,
  VersionOneRuleSetFault,
} from "../../../domain/rule-set/upgrade/version-one-rule-set-fault.ts";
import { TEXT_FORM_REFUSALS } from "../field-refused-fields.ts";
import type { FailureFieldsTable } from "../load-failures/failure-fields-table.ts";
import { mapTextsToLines, WHOLE_FILE } from "../load-failures/refused-fields-text.ts";
import { mapSourceCaseFaultsToLines } from "../load-failures/source-case-fault-fields.ts";
import { mapVersionOneFieldRefusedToFields } from "./version-one-field-refusal-fields.ts";

export const VERSION_ONE_RULE_SET_FAULT_FIELDS: FailureFieldsTable<VersionOneRuleSetFault> = {
  "version-one-fields-refused": ({ failure }) => [
    mapTextsToLines({
      texts: failure.fields.map((field) =>
        mapVersionOneFieldRefusedToFields({ field, whole: WHOLE_FILE }).join(" "),
      ),
    }),
  ],
  "clause-cases-refused": ({ failure }) => [mapSourceCaseFaultsToLines(failure)],
  "clause-without-piece": ({ failure }) => [
    "no piece runs",
    clauseAddressText({ address: failure.clause }),
  ],
  "clause-without-examples": ({ failure }) => [
    "no piece that runs",
    clauseAddressText({ address: failure.clause }),
    "holds its examples",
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

export const CLAUSE_WITHOUT_FORMS_FIELDS: FailureFieldsTable<ClauseWithoutForms> = {
  "clause-without-forms": ({ failure }) => [
    "no piece declares the forms of",
    clauseAddressText({ address: failure.clause }),
  ],
};
