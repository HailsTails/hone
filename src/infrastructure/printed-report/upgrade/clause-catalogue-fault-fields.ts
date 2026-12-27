import type { ClauseCatalogueFault } from "../../../domain/language-layer/upgrade/clause-catalogue-fault.ts";
import { clauseAddressText } from "../../../domain/rule-set/upgrade/clause-address.ts";
import {
  mapRepeatToFields,
  mapUnheldNameToFields,
} from "../load-failures/catalogue-holding-fields.ts";
import type { FailureFieldsTable } from "../load-failures/failure-fields-table.ts";

export const CLAUSE_CATALOGUE_FAULT_FIELDS: FailureFieldsTable<ClauseCatalogueFault> = {
  "clause-listed-twice": ({ failure }) =>
    mapRepeatToFields({
      holder: "clauses holds",
      held: clauseAddressText({ address: failure.clause }),
    }),
  "clause-checked-twice": ({ failure }) =>
    mapRepeatToFields({
      holder: `the checks of ${failure.symptom} name`,
      held: clauseAddressText({ address: failure.clause }),
    }),
  "form-listed-twice": ({ failure }) =>
    mapRepeatToFields({
      holder: `the forms of ${clauseAddressText({ address: failure.clause })} hold`,
      held: failure.form,
    }),
  "clause-unheld": ({ failure }) =>
    mapUnheldNameToFields({
      holder: "checks names",
      name: clauseAddressText({ address: failure.clause }),
    }),
  "seen-name-unheld": ({ failure }) =>
    mapUnheldNameToFields({ holder: "clauses names", name: failure.name }),
  "check-out-of-sight": ({ failure }) => [
    `checks names ${failure.check} on ${clauseAddressText({ address: failure.clause })}, which does not see ${failure.symptom}`,
  ],
  "sighting-unchecked": ({ failure }) => [
    `${clauseAddressText({ address: failure.clause })} sees ${failure.symptom}, which no check names`,
  ],
};
