import type { TextForm } from "../../../domain/json-values/field-refused.ts";
import type {
  VersionOneFieldRefusal,
  VersionOneFieldRefused,
} from "../../../domain/report/upgrade/version-one-field-refused.ts";
import { CLAUSE_ADDRESS_FORM } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { VersionOneTextForm } from "../../../domain/rule-set/upgrade/version-one-identifiers.ts";
import {
  FIELD_REFUSAL_FIELDS,
  mapFieldPathToText,
  TEXT_FORM_REFUSALS,
} from "../field-refused-fields.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../load-failures/failure-fields-table.ts";

export const VERSION_ONE_TEXT_FORM_REFUSALS: {
  readonly [Form in TextForm | VersionOneTextForm]: string;
} = {
  ...TEXT_FORM_REFUSALS,
  "clause-address": `is not a clause address of the form ${CLAUSE_ADDRESS_FORM}`,
  "discipline-id": "is not a discipline's id, such as CD-14",
  "clause-id":
    "is not a clause's name: a lower-case letter, then lower-case letters, digits and hyphens",
};

const VERSION_ONE_FIELD_REFUSAL_FIELDS: FailureFieldsTable<VersionOneFieldRefusal> = {
  ...FIELD_REFUSAL_FIELDS,
  "text-misformed": ({ failure }) => [VERSION_ONE_TEXT_FORM_REFUSALS[failure.form]],
  "value-repeated": ({ failure }) => [`repeats entry ${failure.first}`],
  "differs-from-folder": ({ failure }) => ["differs from its folder name", failure.folder],
  "clause-undeclared": ({ failure }) => ["is not declared by discipline", failure.discipline],
  "case-edition-undeclared": ({ failure }) => [
    `lacks edition ${failure.edition}, which case ${failure.sourceCase} runs under`,
  ],
};

export const mapVersionOneFieldRefusedToFields = (request: {
  readonly field: VersionOneFieldRefused;
  readonly whole: string;
}): readonly string[] => {
  const { path, refusal } = request.field;
  return [
    mapFieldPathToText({ path, whole: request.whole }),
    ...mapFailureToFields({
      table: VERSION_ONE_FIELD_REFUSAL_FIELDS,
      wording: { failure: refusal },
    }),
  ];
};
