import { CHECK_ADDRESS_FORM } from "../../../domain/language-layer/check-address-text.ts";
import type { FieldRefusal } from "../../../domain/report/field-refused.ts";
import type { MalformedDetail } from "../../../domain/report/malformed-detail.ts";
import { CLAUSE_ADDRESS_FORM, clauseAddressText } from "../../../domain/rule-set/clause-address.ts";
import type { VersionOneNamesFault } from "../../../domain/rule-set/version-one-names-fault.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

const FIELD_REFUSAL_FIELDS: FailureFieldsTable<FieldRefusal, unknown> = {
  missing: () => ["is missing"],
  "wrong-type": ({ failure }) => ["must be of type", failure.type],
  "text-too-short": ({ failure }) => [`needs ${failure.minimum} or more characters`],
  "list-too-short": ({ failure }) => [`needs ${failure.minimum} or more entries`],
  "value-not-allowed": ({ failure }) => [
    "must be",
    failure.allowed.map((allowed) => JSON.stringify(allowed)).join(" or "),
  ],
  "not-a-catalogue-name": () => ["is not a lower-case hyphenated name"],
  "fits-no-form": () => ["fits none of the forms allowed"],
  "key-not-allowed": () => ["is not a key allowed here"],
};

const NAMES_FAULT_FIELDS: FailureFieldsTable<VersionOneNamesFault, unknown> = {
  "field-refused": ({ failure }) => [
    failure.path.length === 0 ? "the whole file" : failure.path.join("."),
    ...mapFailureToFields({
      table: FIELD_REFUSAL_FIELDS,
      wording: { failure: failure.refusal },
    }),
  ],
  "clause-address-malformed": ({ failure }) => [
    JSON.stringify(failure.clause),
    `is not a clause address of the form ${CLAUSE_ADDRESS_FORM}`,
  ],
  "check-address-malformed": ({ failure }) => [
    clauseAddressText({ address: failure.clause }),
    `names ${JSON.stringify(failure.check)}, which is not a check address of the form ${CHECK_ADDRESS_FORM}`,
  ],
  "check-named-twice": ({ failure }) => [failure.check, "is named by more than one clause"],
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

const mapNamesFaultToLine = (request: { readonly failure: VersionOneNamesFault }): string =>
  ["✖", ...mapFailureToFields({ table: NAMES_FAULT_FIELDS, wording: request })].join(" ");

export const mapMalformedDetailToText = (request: { readonly detail: MalformedDetail }): string => {
  const { detail } = request;
  switch (detail.kind) {
    case "parser-text":
    case "unconverted":
      return detail.text;
    case "version-one-names":
      return detail.faults.map((failure) => mapNamesFaultToLine({ failure })).join("\n");
  }
};
