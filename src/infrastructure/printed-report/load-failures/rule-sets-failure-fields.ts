import type { RuleSetsFailure } from "../../../domain/rule-set/rule-sets-failure.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { RULE_SET_FAULT_FIELDS } from "./rule-set-fault-fields.ts";
import { mapUpgradeWordingToCommand, type UpgradeWording } from "./upgrade-wording.ts";

const RULE_SETS_FAILURE_FIELDS: FailureFieldsTable<RuleSetsFailure, UpgradeWording> = {
  "rule-set-invalid": ({ failure }) => [
    failure.kind,
    failure.path,
    ...mapFailureToFields({ table: RULE_SET_FAULT_FIELDS, wording: { failure: failure.fault } }),
  ],
  "unknown-rule-set": ({ failure }) => [failure.kind, failure.name],
  "rule-sets-share-a-check": ({ failure }) => [
    failure.kind,
    `${failure.check}:`,
    `rule sets ${failure.ruleSets.join(" and ")} both hold this check, so its findings and records would be credited to the wrong one; rename the check in one of them`,
  ],
  "rule-set-not-upgraded": (request) => [
    request.failure.kind,
    `${request.failure.path}:`,
    `this rule set is in the version 1 layout; run ${mapUpgradeWordingToCommand(request)}, which rewrites it for this version, and commit what it writes`,
  ],
  "rule-set-half-upgraded": ({ failure }) => [
    failure.kind,
    `${failure.path}:`,
    "this rule set holds both version 1 discipline files and items of this version, so an upgrade stopped part way; remove these version 1 files, or restore the rule set from version control and run the upgrade again:",
    ...failure.files,
  ],
};

export const mapRuleSetsFailureToFields = (request: {
  readonly failure: RuleSetsFailure;
  readonly upgradeCommand: string | undefined;
}): readonly string[] => mapFailureToFields({ table: RULE_SETS_FAILURE_FIELDS, wording: request });
