import { CHECK_ADDRESS_FORM } from "../../../domain/language-layer/check-address-text.ts";
import type { VersionTwoNamesFault } from "../../../domain/language-layer/upgrade/version-two-names-fault.ts";
import type { ExceptionsFileFault } from "../../../domain/records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import type {
  VersionOneMalformedDetail,
  VersionOneNamesMalformed,
} from "../../../domain/report/upgrade/version-one-malformed-detail.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { clauseAddressText } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { VersionOneNamesFault } from "../../../domain/rule-set/upgrade/version-one-names-fault.ts";
import { mapFieldRefusedToFields } from "../field-refused-fields.ts";
import { CATALOGUE_FAULT_FIELDS } from "../load-failures/catalogue-fault-fields.ts";
import {
  type FailureFieldsTable,
  mapFailureToText,
} from "../load-failures/failure-fields-table.ts";
import { mapTextsToLines, WHOLE_FILE } from "../load-failures/refused-fields-text.ts";
import { mapCheckNamedTwiceToFields } from "./check-named-twice-fields.ts";
import { VERSION_ONE_TEXT_FORM_REFUSALS } from "./version-one-field-refusal-fields.ts";
import { VERSION_ONE_SETTINGS_FAULT_FIELDS } from "./version-one-settings-fault-fields.ts";

const NAMES_FAULT_FIELDS: FailureFieldsTable<VersionOneNamesFault> = {
  "field-refused": ({ failure }) => mapFieldRefusedToFields({ field: failure, whole: WHOLE_FILE }),
  "clause-address-malformed": ({ failure }) => [
    JSON.stringify(failure.clause),
    VERSION_ONE_TEXT_FORM_REFUSALS["clause-address"],
  ],
  "check-address-malformed": ({ failure }) => [
    clauseAddressText({ address: failure.clause }),
    `names ${JSON.stringify(failure.check)}, which is not a check address of the form ${CHECK_ADDRESS_FORM}`,
  ],
  "check-named-twice": mapCheckNamedTwiceToFields,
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
  "check-named-twice": mapCheckNamedTwiceToFields,
};

export const VERSION_ONE_MALFORMED_DETAIL_FIELDS: FailureFieldsTable<VersionOneMalformedDetail> = {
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
  "exceptions-file": ({ failure: detail }) => [
    mapTextsToLines({
      texts: detail.faults.map((failure) =>
        mapFailureToText({ table: EXCEPTIONS_FILE_FAULT_FIELDS, wording: { failure } }),
      ),
    }),
  ],
  "version-two-names": ({ failure: detail }) => [
    mapTextsToLines({
      texts: detail.faults.map((failure) =>
        mapFailureToText({ table: VERSION_TWO_NAMES_FAULT_FIELDS, wording: { failure } }),
      ),
    }),
  ],
};

export const VERSION_ONE_NAMES_MALFORMED_FIELDS: FailureFieldsTable<VersionOneNamesMalformed> = {
  "version-one-names": ({ failure: detail }) => [
    mapTextsToLines({
      texts: detail.faults.map((failure) =>
        mapFailureToText({ table: NAMES_FAULT_FIELDS, wording: { failure } }),
      ),
    }),
  ],
};
