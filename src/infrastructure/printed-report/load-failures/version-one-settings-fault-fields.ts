import { DOC_PAGES, mapDocPageToText } from "../../../domain/report/doc-page.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { clauseAddressText, TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { NOT_ADOPTED, NOT_RUN } from "../../../domain/rule-set/identifiers.ts";
import { RULE_SET_SEPARATOR } from "../../../domain/rule-set/rule-set-facts.ts";
import type { CheckSettingsListing } from "../../../domain/settings/check-choices.ts";
import { JSON_KIND_NAMES } from "../../../domain/settings/json-values/json-kind.ts";
import type { VersionOneSettingsFault } from "../../../domain/settings/selection/version-one-settings-fault.ts";
import { mapFieldRefusedToFields } from "../field-refused-fields.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";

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
  "field-refused": ({ failure, whole }) => mapFieldRefusedToFields({ field: failure, whole }),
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
  "clause-takes-no-settings": ({ failure }) => [
    mapClauseToSettingsField(failure),
    "its piece takes no settings",
  ],
  "setting-not-taken": ({ failure }) => [
    mapClauseToSettingsField(failure),
    `its piece takes no ${failure.setting}; it takes ${failure.taken.join(", ")}`,
  ],
  "setting-of-another-kind": ({ failure }) => [
    mapClauseToSettingsField(failure),
    `${failure.setting} must be ${JSON_KIND_NAMES[failure.expected]}, as its default is`,
  ],
  "setting-not-a-choice": ({ failure }) => [
    mapClauseToSettingsField(failure),
    `${failure.setting} must be one of`,
    failure.choices.map((choice) => JSON.stringify(choice)).join(", "),
  ],
};
