import type { RuleSetFault } from "../../../domain/rule-set/rule-set-fault.ts";
import { VERSION_ONE_RULE_SET_FAULT_FIELDS } from "../upgrade/version-one-rule-set-fault-fields.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { mapRefusedFieldsToLines, WHOLE_FILE } from "./refused-fields-text.ts";

export const RULE_SET_FAULT_FIELDS: FailureFieldsTable<RuleSetFault> = {
  ...VERSION_ONE_RULE_SET_FAULT_FIELDS,
  "fields-refused": ({ failure }) => [
    mapRefusedFieldsToLines({ fields: failure.fields, whole: WHOLE_FILE }),
  ],
  "folder-unresolvable": ({ failure }) => [
    "the directory of rule set",
    failure.ruleSet,
    "resolves to no absolute path",
  ],
};
