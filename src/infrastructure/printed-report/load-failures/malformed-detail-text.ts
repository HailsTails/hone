import { CHECK_ADDRESS_FORM } from "../../../domain/language-layer/check-address-text.ts";
import type { ItemFault } from "../../../domain/language-layer/item-fault.ts";
import type { VersionTwoNamesFault } from "../../../domain/language-layer/version-two-names-fault.ts";
import type { ExceptionsFileFault } from "../../../domain/records/discipline-exceptions/exceptions-file-fault.ts";
import type { MalformedDetail } from "../../../domain/report/malformed-detail.ts";
import { TOOL_RULE_SET, clauseAddressText } from "../../../domain/rule-set/clause-address.ts";
import type { VersionOneNamesFault } from "../../../domain/rule-set/version-one-names-fault.ts";
import type {
  CheckSettingDeclarationRefusal,
  CheckSettingValueRefusal,
} from "../../../domain/settings/clause-settings/check-setting-refusal.ts";
import { mapFieldRefusedToFields, TEXT_FORM_REFUSALS } from "../field-refused-fields.ts";
import { CATALOGUE_FAULT_FIELDS } from "./catalogue-fault-fields.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
  mapFailureToText,
} from "./failure-fields-table.ts";
import { SETTINGS_FAULT_FIELDS } from "./settings-fault-fields.ts";

const WHOLE_FILE = "the whole file";

const mapTextsToLines = (request: { readonly texts: readonly string[] }): string =>
  request.texts.map((text) => `✖ ${text}`).join("\n");

const ITEM_FAULT_FIELDS: FailureFieldsTable<ItemFault, unknown> = {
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
    mapTextsToLines({
      texts: failure.fields.map((field) =>
        mapFieldRefusedToFields({ field, whole: WHOLE_FILE }).join(" "),
      ),
    }),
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

const NAMES_FAULT_FIELDS: FailureFieldsTable<VersionOneNamesFault, unknown> = {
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

const SETTING_VALUE_FIELDS: FailureFieldsTable<CheckSettingValueRefusal, unknown> = {
  "not-a-text-list": ({ failure }) => [failure.setting, "must be a list of non-empty text"],
  "not-a-pattern": ({ failure }) => [
    failure.setting,
    "entry",
    JSON.stringify(failure.entry),
    "is not a regular expression:",
    failure.engine.text,
  ],
};

const SETTING_DECLARATION_FIELDS: FailureFieldsTable<CheckSettingDeclarationRefusal, unknown> = {
  "kind-disagrees": ({ failure }) => [
    failure.setting,
    "is declared",
    `${failure.declared},`,
    "but its implementation declares it",
    failure.implementation,
  ],
  "choices-on-a-list": ({ failure }) => [
    failure.setting,
    "is a",
    failure.settingKind,
    "setting, which takes no choices",
  ],
  "default-refused": ({ failure }) => [
    "the default of",
    ...mapFailureToFields({ table: SETTING_VALUE_FIELDS, wording: { failure: failure.refusal } }),
  ],
};

const EXCEPTIONS_FILE_FAULT_FIELDS: FailureFieldsTable<ExceptionsFileFault, unknown> = {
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

const VERSION_TWO_NAMES_FAULT_FIELDS: FailureFieldsTable<VersionTwoNamesFault, unknown> = {
  "field-refused": ({ failure }) => mapFieldRefusedToFields({ field: failure, whole: WHOLE_FILE }),
  "case-misnamed": CATALOGUE_FAULT_FIELDS["case-misnamed"],
  "point-unowed": CATALOGUE_FAULT_FIELDS["point-unowed"],
  "clause-key-malformed": ({ failure }) => [
    JSON.stringify(failure.clause),
    "is not a clause of the form <ID>#<clause>",
  ],
  "check-named-twice": ({ failure }) => [failure.check, NAMED_BY_MORE_THAN_ONE_CLAUSE],
};

export const mapMalformedDetailToText = (request: { readonly detail: MalformedDetail }): string => {
  const { detail } = request;
  switch (detail.kind) {
    case "parser-text":
    case "unconverted":
      return detail.text;
    case "check-setting-refused":
      return [
        `checkSettings for ${detail.check}:`,
        ...mapFailureToFields({
          table: SETTING_VALUE_FIELDS,
          wording: { failure: detail.refusal },
        }),
      ].join(" ");
    case "setting-declaration-refused":
      return [
        `${detail.check}:`,
        ...mapFailureToFields({
          table: SETTING_DECLARATION_FIELDS,
          wording: { failure: detail.refusal },
        }),
      ].join(" ");
    case "item":
      return mapFailureToText({
        table: ITEM_FAULT_FIELDS,
        wording: { failure: detail.fault },
      });
    case "exceptions-file":
      return mapTextsToLines({
        texts: detail.faults.map((failure) =>
          mapFailureToText({ table: EXCEPTIONS_FILE_FAULT_FIELDS, wording: { failure } }),
        ),
      });
    case "settings-file":
      return mapTextsToLines({
        texts: detail.faults.map((failure) =>
          mapFailureToText({
            table: SETTINGS_FAULT_FIELDS,
            wording: { failure, whole: WHOLE_FILE },
          }),
        ),
      });
    case "version-one-names":
      return mapTextsToLines({
        texts: detail.faults.map((failure) =>
          mapFailureToText({ table: NAMES_FAULT_FIELDS, wording: { failure } }),
        ),
      });
    case "catalogue":
      return mapTextsToLines({
        texts: detail.faults.map((failure) =>
          mapFailureToText({ table: CATALOGUE_FAULT_FIELDS, wording: { failure } }),
        ),
      });
    case "version-two-names":
      return mapTextsToLines({
        texts: detail.faults.map((failure) =>
          mapFailureToText({ table: VERSION_TWO_NAMES_FAULT_FIELDS, wording: { failure } }),
        ),
      });
  }
};
