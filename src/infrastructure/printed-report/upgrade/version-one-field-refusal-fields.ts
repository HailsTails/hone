import type { ClauseUndeclared } from "../../../domain/report/upgrade/clause-undeclared.ts";
import { CLAUSE_ADDRESS_FORM } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { VersionOneTextForm } from "../../../domain/rule-set/upgrade/version-one-identifiers.ts";
import type { FailureFieldsTable } from "../load-failures/failure-fields-table.ts";

export const VERSION_ONE_TEXT_FORM_REFUSALS: {
  readonly [Form in VersionOneTextForm]: string;
} = {
  "clause-address": `is not a clause address of the form ${CLAUSE_ADDRESS_FORM}`,
  "discipline-id": "is not a discipline's id, such as CD-14",
  "clause-id":
    "is not a clause's name: a lower-case letter, then lower-case letters, digits and hyphens",
};

export const CLAUSE_UNDECLARED_FIELDS: FailureFieldsTable<ClauseUndeclared> = {
  "clause-undeclared": ({ failure }) => ["is not declared by discipline", failure.discipline],
};
