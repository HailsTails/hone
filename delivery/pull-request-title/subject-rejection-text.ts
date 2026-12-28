import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../../src/infrastructure/printed-report/load-failures/failure-fields-table.ts";
import { quoted } from "../../src/infrastructure/printed-report/printed-text.ts";
import { CHANGE_TYPES, type SubjectRejection } from "../commit-subject/conventional-subject.ts";

const EXPECTED_FORM = `A pull request title is its squash commit's subject on main, so it must read type(scope)!: description, with an optional lowercase scope, ! only for a breaking change, and type one of ${CHANGE_TYPES.join(", ")}.`;

const SUBJECT_REJECTION_FIELDS: FailureFieldsTable<SubjectRejection, { readonly title: string }> = {
  unshaped: ({ title }) => [
    `pull request title ${quoted({ text: title })} is not a conventional commit subject.`,
    EXPECTED_FORM,
  ],
  "unknown-type": ({ title, failure }) => [
    `pull request title ${quoted({ text: title })} has the unknown type ${failure.type}.`,
    EXPECTED_FORM,
  ],
};

export const mapSubjectRejectionToText = (request: {
  readonly title: string;
  readonly rejection: SubjectRejection;
}): string =>
  mapFailureToFields({
    table: SUBJECT_REJECTION_FIELDS,
    wording: { title: request.title, failure: request.rejection },
  }).join(" ");
