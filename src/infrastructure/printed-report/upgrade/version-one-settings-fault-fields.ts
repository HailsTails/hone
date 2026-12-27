import { DOC_PAGES, mapDocPageToText } from "../../../domain/report/doc-page.ts";
import { NOT_ADOPTED, NOT_RUN } from "../../../domain/rule-set/identifiers.ts";
import { RULE_SET_SEPARATOR, TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { clauseAddressText } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { CheckSettingsListing } from "../../../domain/settings/check-choices.ts";
import type { VersionOneSettingsFault } from "../../../domain/settings/upgrade/selection/version-one-settings-fault.ts";
import { DECLARED_SETTING_FIELDS } from "../load-failures/check-setting-refusal-fields.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../load-failures/failure-fields-table.ts";
import { mapVersionOneFieldRefusedToFields } from "./version-one-field-refusal-fields.ts";

const UNSETTABLE_LISTINGS: Readonly<Record<CheckSettingsListing, string>> = {
  unlisted: "clauses does not select it",
  "not-run": "clauses runs no mechanism for it, so remove its settings",
  "not-adopted": "clauses does not adopt it, so remove its settings",
};

const mapClauseToSettingsField = (request: { readonly clause: ClauseAddress }): string =>
  `clauseSettings for ${clauseAddressText({ address: request.clause })}:`;

export const VERSION_ONE_SETTINGS_FAULT_FIELDS: FailureFieldsTable<
  VersionOneSettingsFault,
  { readonly whole: string }
> = {
  "field-refused": ({ failure, whole }) =>
    mapVersionOneFieldRefusedToFields({ field: failure, whole }),
  "waived-clauses-removed": () => [
    "assessment.waivedClauses was removed;",
    `in clauses, mark a clause "${NOT_RUN}" when its mechanism does not run, or "${NOT_ADOPTED}" when its rule does not apply; see ${mapDocPageToText({ page: DOC_PAGES.waivedClauses })}`,
  ],
  "assessment-unknown": ({ failure }) => [
    `assessment.${failure.concern}`,
    "is not a key allowed here; assessment takes only",
    failure.taken.join(", "),
  ],
  "settings-of-unrun-clause": ({ failure }) => [
    mapClauseToSettingsField(failure),
    UNSETTABLE_LISTINGS[failure.listing],
  ],
  "clause-settings-given-twice": ({ failure }) => [
    mapClauseToSettingsField(failure),
    "given twice, also as",
    `${TOOL_RULE_SET}${RULE_SET_SEPARATOR}${clauseAddressText({ address: failure.clause })}`,
  ],
  "clause-setting-refused": ({ failure }) => [
    mapClauseToSettingsField(failure),
    ...mapFailureToFields({
      table: DECLARED_SETTING_FIELDS,
      wording: { failure: failure.refusal },
    }),
  ],
};
