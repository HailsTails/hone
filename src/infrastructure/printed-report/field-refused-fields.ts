import { CHECK_ADDRESS_FORM } from "../../domain/language-layer/check-address-text.ts";
import type { FieldRefusal, FieldRefused, TextForm } from "../../domain/report/field-refused.ts";
import { CLAUSE_ADDRESS_FORM } from "../../domain/rule-set/clause-address.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "./load-failures/failure-fields-table.ts";

export const TEXT_FORM_REFUSALS: { readonly [Form in TextForm]: string } = {
  "catalogue-name": "is not a lower-case hyphenated name",
  "check-address": `is not a check address of the form ${CHECK_ADDRESS_FORM}`,
  "repo-path": "is not a repo-relative path",
  "recorded-reach": `is not a symptom's name, or a symptom's name and one of its checks written ${CHECK_ADDRESS_FORM}`,
  "package-name": "is not the name of one direct outside dependency",
  "outside-party": "is not a package's name, a module such as node:fs, or a scheme such as node:",
  "clause-address": `is not a clause address of the form ${CLAUSE_ADDRESS_FORM}`,
  "recorded-text": "is blank",
};

const FIELD_REFUSAL_FIELDS: FailureFieldsTable<FieldRefusal, unknown> = {
  missing: () => ["is missing"],
  "wrong-type": ({ failure }) => ["must be of type", failure.type],
  "text-too-short": ({ failure }) => [`needs ${failure.minimum} or more characters`],
  "list-too-short": ({ failure }) => [`needs ${failure.minimum} or more entries`],
  "number-too-small": ({ failure }) => [`must be ${failure.minimum} or more`],
  "value-not-allowed": ({ failure }) => [
    "must be",
    failure.allowed.map((allowed) => JSON.stringify(allowed)).join(" or "),
  ],
  "text-misformed": ({ failure }) => [TEXT_FORM_REFUSALS[failure.form]],
  "fits-no-form": () => ["fits none of the forms allowed"],
  "key-not-allowed": () => ["is not a key allowed here"],
  "key-renamed": ({ failure }) => ["is named", failure.to, "in version 2"],
};

export const mapFieldRefusedToFields = (request: {
  readonly field: FieldRefused;
  readonly whole: string;
}): readonly string[] => {
  const { path, refusal } = request.field;
  return [
    path.length === 0 ? request.whole : path.join("."),
    ...mapFailureToFields({ table: FIELD_REFUSAL_FIELDS, wording: { failure: refusal } }),
  ];
};
