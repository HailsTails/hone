import { CHECK_ADDRESS_FORM } from "../../../domain/language-layer/check-address-text.ts";
import type { ItemFault } from "../../../domain/language-layer/item-fault.ts";
import type { VersionTwoNamesFault } from "../../../domain/language-layer/version-two-names-fault.ts";
import type { ExceptionsFileFault } from "../../../domain/records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import type { MalformedDetail } from "../../../domain/report/malformed-detail.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { clauseAddressText } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { VersionOneNamesFault } from "../../../domain/rule-set/upgrade/version-one-names-fault.ts";
import { mapFieldRefusedToFields, TEXT_FORM_REFUSALS } from "../field-refused-fields.ts";
import { CATALOGUE_FAULT_FIELDS } from "./catalogue-fault-fields.ts";
import { CHECK_EXAMPLES_FAULT_FIELDS } from "./check-examples-fault-fields.ts";
import {
  mapCheckSettingRefusedToFields,
  mapSettingDeclarationRefusedToFields,
} from "./check-setting-refusal-fields.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
  mapFailureToText,
} from "./failure-fields-table.ts";
import { PIECE_DECLARATION_FAULT_FIELDS } from "./piece-declaration-fault-fields.ts";
import { mapRefusedFieldsToLines, mapTextsToLines, WHOLE_FILE } from "./refused-fields-text.ts";
import { SETTINGS_FAULT_FIELDS } from "./settings-fault-fields.ts";
import { VERSION_ONE_SETTINGS_FAULT_FIELDS } from "./version-one-settings-fault-fields.ts";

const ITEM_FAULT_FIELDS: FailureFieldsTable<ItemFault> = {
  "title-missing": () => ["does not start with a title line, # <title>"],
  "fence-unclosed": () => ["has a fenced block that is never closed"],
  "facts-block-missing": () => ["holds no closed json block of facts"],
  "text-above-facts": () => ["holds more than its title line above its json block of facts"],
  "outside-item-folders": () => ["sits where no kind of item is kept"],
  "item-name-malformed": ({ failure }) => [failure.name, TEXT_FORM_REFUSALS["catalogue-name"]],
  "record-kind-unknown": ({ failure }) => [failure.name, "is not the name of a record kind"],
  "symptom-folder-malformed": ({ failure }) => [
    failure.folder,
    `${TEXT_FORM_REFUSALS["catalogue-name"]}, and a check sits in the folder of its symptom`,
  ],
  "recipe-folder-malformed": ({ failure }) => [
    failure.folder,
    `${TEXT_FORM_REFUSALS["catalogue-name"]}, and an example sits in the folder of its recipe`,
  ],
  "page-missing": ({ failure }) => [
    "has no",
    failure.page,
    "beside it to hold its title and prose",
  ],
  "facts-file-missing": ({ failure }) => ["has no", failure.facts, "beside it to hold its facts"],
  "facts-in-both-files": ({ failure }) => [
    "holds a fenced json block, and its facts sit in",
    failure.facts,
    "beside it",
  ],
  "facts-refused": ({ failure }) => [
    mapRefusedFieldsToLines({ fields: failure.fields, whole: WHOLE_FILE }),
  ],
  "check-unheld": ({ failure }) => [
    `the version 1 names give ${failure.check}, which no item holds`,
  ],
  "recipe-unheld": ({ failure }) => [
    `the example ${failure.example} sits in the folder of ${failure.recipe}, which no item holds`,
  ],
  "example-held-twice": ({ failure }) => ["holds the example", failure.example, "twice"],
  "example-page-differs": ({ failure }) => [
    `holds the example ${failure.example}, which ${failure.page} already holds with other text; keep one of the two`,
  ],
  "example-heading-differs": ({ failure }) => [
    `has no heading for its example ${failure.example}, and its heading "${failure.heading}" names no example; make the heading and the example's anchor agree`,
  ],
};

const NAMED_BY_MORE_THAN_ONE_CLAUSE = "is named by more than one clause";

const NAMES_FAULT_FIELDS: FailureFieldsTable<VersionOneNamesFault> = {
  "field-refused": ({ failure }) => mapFieldRefusedToFields({ field: failure, whole: WHOLE_FILE }),
  "clause-address-malformed": ({ failure }) => [
    JSON.stringify(failure.clause),
    TEXT_FORM_REFUSALS["clause-address"],
  ],
  "check-address-malformed": ({ failure }) => [
    clauseAddressText({ address: failure.clause }),
    `names ${JSON.stringify(failure.check)}, which is not a check address of the form ${CHECK_ADDRESS_FORM}`,
  ],
  "check-named-twice": ({ failure }) => [failure.check, NAMED_BY_MORE_THAN_ONE_CLAUSE],
  "clause-listed-twice": ({ failure }) => [
    clauseAddressText({ address: failure.clause }),
    "is listed more than once",
  ],
  "check-without-anchor": ({ failure }) => [
    clauseAddressText({ address: failure.clause }),
    "names a check but has no anchor",
  ],
  "anchor-without-check": ({ failure }) => [
    clauseAddressText({ address: failure.clause }),
    "has an anchor but names no check",
  ],
  "clause-of-another-rule-set": ({ failure }) => [
    clauseAddressText({ address: failure.clause }),
    "is not a clause of this rule set",
  ],
};

const EXCEPTIONS_FILE_FAULT_FIELDS: FailureFieldsTable<ExceptionsFileFault> = {
  "field-refused": ({ failure }) => mapFieldRefusedToFields({ field: failure, whole: WHOLE_FILE }),
  "record-misplaced": ({ failure }) => [
    `exceptions.${failure.index}`,
    `is a ${failure.record} on ${failure.clause}, which belongs in`,
    failure.belongsIn,
  ],
  "outside-record-folders": ({ failure }) => [
    `is not a records file: ${failure.exceptionsFolder} holds only the folders ${failure.recordFolders.join(", ")}, each holding one <discipline>${failure.extension} for each discipline, inside a folder named for its rule set when that rule set is not ${TOOL_RULE_SET}`,
  ],
};

const VERSION_TWO_NAMES_FAULT_FIELDS: FailureFieldsTable<VersionTwoNamesFault> = {
  "field-refused": ({ failure }) => mapFieldRefusedToFields({ field: failure, whole: WHOLE_FILE }),
  "case-misnamed": CATALOGUE_FAULT_FIELDS["case-misnamed"],
  "point-unowed": CATALOGUE_FAULT_FIELDS["point-unowed"],
  "clause-key-malformed": ({ failure }) => [
    JSON.stringify(failure.clause),
    "is not a clause of the form <ID>#<clause>",
  ],
  "check-named-twice": ({ failure }) => [failure.check, NAMED_BY_MORE_THAN_ONE_CLAUSE],
};

const MALFORMED_DETAIL_FIELDS: FailureFieldsTable<MalformedDetail> = {
  ...PIECE_DECLARATION_FAULT_FIELDS,
  "parser-text": ({ failure }) => [failure.text],
  unconverted: ({ failure }) => [failure.text],
  "check-setting-refused": ({ failure }) => mapCheckSettingRefusedToFields({ refused: failure }),
  "setting-declaration-refused": ({ failure }) =>
    mapSettingDeclarationRefusedToFields({ refused: failure }),
  "checks-unrun": ({ failure }) => ["no piece runs the clause of", failure.checks.join(", ")],
  "form-check-unregistered": ({ failure }) => [
    `form ${failure.form} names ${failure.check},`,
    "and no piece of that check points back here",
  ],
  "examples-shared-without-form": ({ failure }) => [
    failure.check,
    `shares the examples of ${failure.owner},`,
    "which gives it no form",
  ],
  "check-examples": ({ failure: detail }) => [
    mapTextsToLines({
      texts: detail.faults.map((failure) =>
        mapFailureToText({ table: CHECK_EXAMPLES_FAULT_FIELDS, wording: { failure } }),
      ),
    }),
  ],
  item: ({ failure }) =>
    mapFailureToFields({ table: ITEM_FAULT_FIELDS, wording: { failure: failure.fault } }),
  "exceptions-file": ({ failure: detail }) => [
    mapTextsToLines({
      texts: detail.faults.map((failure) =>
        mapFailureToText({ table: EXCEPTIONS_FILE_FAULT_FIELDS, wording: { failure } }),
      ),
    }),
  ],
  "settings-file": ({ failure: detail }) => [
    mapTextsToLines({
      texts: detail.faults.map((failure) =>
        mapFailureToText({ table: SETTINGS_FAULT_FIELDS, wording: { failure, whole: WHOLE_FILE } }),
      ),
    }),
  ],
  "version-one-settings": ({ failure: detail }) => [
    mapTextsToLines({
      texts: detail.faults.map((failure) =>
        mapFailureToText({
          table: VERSION_ONE_SETTINGS_FAULT_FIELDS,
          wording: { failure, whole: WHOLE_FILE },
        }),
      ),
    }),
  ],
  "version-one-names": ({ failure: detail }) => [
    mapTextsToLines({
      texts: detail.faults.map((failure) =>
        mapFailureToText({ table: NAMES_FAULT_FIELDS, wording: { failure } }),
      ),
    }),
  ],
  catalogue: ({ failure: detail }) => [
    mapTextsToLines({
      texts: detail.faults.map((failure) =>
        mapFailureToText({ table: CATALOGUE_FAULT_FIELDS, wording: { failure } }),
      ),
    }),
  ],
  "fields-refused": ({ failure }) => [
    mapRefusedFieldsToLines({ fields: failure.fields, whole: WHOLE_FILE }),
  ],
  "version-two-names": ({ failure: detail }) => [
    mapTextsToLines({
      texts: detail.faults.map((failure) =>
        mapFailureToText({ table: VERSION_TWO_NAMES_FAULT_FIELDS, wording: { failure } }),
      ),
    }),
  ],
};

export const mapMalformedDetailToText = (request: { readonly detail: MalformedDetail }): string =>
  mapFailureToText({ table: MALFORMED_DETAIL_FIELDS, wording: { failure: request.detail } });
