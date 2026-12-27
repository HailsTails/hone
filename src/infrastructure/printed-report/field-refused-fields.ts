import { CHECK_ADDRESS_FORM } from "../../domain/language-layer/check-address-text.ts";
import type { FieldRefusal, FieldRefused, TextForm } from "../../domain/report/field-refused.ts";
import { NOT_ADOPTED, NOT_RUN } from "../../domain/rule-set/identifiers.ts";
import { CLAUSE_ADDRESS_FORM } from "../../domain/rule-set/upgrade/clause-address.ts";
import { JSON_KIND_NAMES } from "../../domain/settings/json-values/json-kind.ts";
import { LISTED_ADDRESS_FORM } from "../../domain/settings/listed-address.ts";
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
  "repo-path-without-wildcards": "is a glob, and only a repo-relative path is read here",
  "listed-address": `is not a check address of the form ${LISTED_ADDRESS_FORM}`,
  "rule-set-name":
    "is not a rule set's name: a lower-case letter, then lower-case letters, digits and hyphens",
  "discipline-id": "is not a discipline's id, such as CD-14",
  "clause-id":
    "is not a clause's name: a lower-case letter, then lower-case letters, digits and hyphens",
  edition: "is not an edition: a whole number from 1, written as text",
  commit: "is not a complete lower-case commit name",
  "absolute-path": "is not an absolute path",
  "rule-set-location": "is neither . nor a repo-relative path to the rule set's folder",
  "check-state": `is not an engine's name, ${NOT_RUN} or ${NOT_ADOPTED}`,
  "generated-folder": "names no files under a named folder, such as src/generated/**",
  "generated-wildcards": "uses a wildcard other than *, ** and ?",
  "generated-ending": "ends with /; name the folder without it",
  "layer-name": "is not one name part, such as domain",
  "test-file-suffix": "is not the name part before the extension, such as test",
  "folder-name": "is not one folder name of letters, digits, _ and -",
  "piece-module": "is not a path inside the piece folder ending in .ts, or .js in a built install",
  "oxlint-rule-id": "is not a plugin name and a rule name joined by /, such as eslint/max-params",
};

const FIELD_REFUSAL_FIELDS: FailureFieldsTable<FieldRefusal> = {
  missing: () => ["is missing"],
  "wrong-type": ({ failure }) => ["must be of type", failure.type],
  "text-too-short": ({ failure }) => [`needs ${failure.minimum} or more characters`],
  "list-too-short": ({ failure }) => [`needs ${failure.minimum} or more entries`],
  "list-too-long": ({ failure }) => [`holds more than ${failure.maximum} entries`],
  "number-too-small": ({ failure }) => [`must be ${failure.minimum} or more`],
  "value-not-allowed": ({ failure }) => [
    "must be",
    failure.allowed.map((allowed) => JSON.stringify(allowed)).join(" or "),
  ],
  "text-misformed": ({ failure }) => [TEXT_FORM_REFUSALS[failure.form]],
  "fits-no-form": () => ["fits none of the forms allowed"],
  "key-not-allowed": () => ["is not a key allowed here"],
  "key-renamed": ({ failure }) => ["is named", failure.to, "in version 2"],
  "entry-out-of-order": ({ failure }) => [
    `comes after ${failure.previous}, and each entry must rise above the one before it`,
  ],
  "kind-unlike-default": ({ failure }) => [
    `must be ${JSON_KIND_NAMES[failure.expected]}, as the default is`,
  ],
  "default-not-a-choice": () => ["must be one of the choices"],
  "setting-reserved-for-editions": () => [
    "is reserved for the clause's editions; declare them under editions",
  ],
  "setting-held-by-implementation": () => ["belongs to the referenced declaration"],
  "left-out-when-types-read": () => [
    'must be left out of a piece whose settings say "types": "read"',
  ],
  "value-repeated": ({ failure }) => [`repeats entry ${failure.first}`],
  "differs-from-folder": ({ failure }) => ["differs from its folder name", failure.folder],
  "clause-undeclared": ({ failure }) => ["is not declared by discipline", failure.discipline],
  "case-edition-undeclared": ({ failure }) => [
    `lacks edition ${failure.edition}, which case ${failure.sourceCase} runs under`,
  ],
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
