import type { FieldRefused } from "../../../domain/json-values/field-refused.ts";
import type { RecordsDocumentRefusal } from "../../../domain/records/hone-records/hone-record.ts";
import type { HoneRecordsFailure } from "../../../domain/records/hone-records/hone-records-failure.ts";
import { NAMED_FOLDER_KINDS } from "../../../domain/records/hone-records/named-folder-kind.ts";
import {
  RECORDS_FILE_EXTENSION,
  RECORDS_FOLDER,
  SINGLE_FILE_KINDS,
} from "../../../domain/records/hone-records/records-layout.ts";
import type { RecordsFolderFailure } from "../../../domain/records/records-folder-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { mapFieldRefusedToFields } from "../field-refused-fields.ts";
import { onOneLine, quoted } from "../printed-text.ts";
import { recordsFileText } from "../records/record-lines.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

const WHOLE_DOCUMENT = "document";

const RECORDS_REFUSED = "records-refused";

const RECORDS_FILES = `a records file is ${SINGLE_FILE_KINDS.map((kind) => `${kind}${RECORDS_FILE_EXTENSION}`).join(" or ")}, or a ${RECORDS_FILE_EXTENSION} file named for its symptom, or for its recipe in ${NAMED_FOLDER_KINDS.at(-1)}, inside the folder ${NAMED_FOLDER_KINDS.slice(0, -1).join(", ")} or ${NAMED_FOLDER_KINDS.at(-1)} of ${RECORDS_FOLDER}`;

const mapFieldToText = (request: { readonly field: FieldRefused }): string =>
  mapFieldRefusedToFields({ field: request.field, whole: WHOLE_DOCUMENT }).join(" ");

const mapDocumentRefusalToText = (request: {
  readonly refusal: RecordsDocumentRefusal;
}): string => {
  const { refusal } = request;
  const lead = `${recordsFileText(refusal)} ${refusal.kind}`;
  switch (refusal.kind) {
    case "not-a-records-file":
      return lead;
    case "unknown-rule-set":
      return `${lead} ${refusal.ruleSet}: no check this run reads comes from that rule set; declare it in ${refusal.settingsFile} and list its checks, or remove its records`;
    case "document-refused":
      return `${lead} ${onOneLine({ text: refusal.fields.map((field) => mapFieldToText({ field })).join(", ") })}`;
    case "place-unread":
      return `${lead} records[${refusal.index}]: this run never read a record there, so it writes nothing; run the command again`;
  }
};

const mapRecordsFileAndDetailToFields = (request: {
  readonly failure: { readonly kind: string; readonly file: RepoPath; readonly detail: string };
}): readonly string[] => [
  request.failure.kind,
  recordsFileText(request.failure),
  request.failure.detail,
];

const RECORDS_FOLDER_FAILURE_FIELDS: FailureFieldsTable<RecordsFolderFailure> = {
  "records-folder-unreadable": ({ failure }) => [
    failure.kind,
    recordsFileText({ file: failure.folder }),
    failure.detail,
  ],
  "records-file-unreadable": mapRecordsFileAndDetailToFields,
  "records-file-not-json": mapRecordsFileAndDetailToFields,
  "not-a-records-file": ({ failure }) => [
    failure.kind,
    `${recordsFileText(failure)}:`,
    `${RECORDS_FILES}; move this file to where its kind belongs, or out of ${RECORDS_FOLDER} if it holds no records`,
  ],
  "not-a-records-name": ({ failure }) => [
    failure.kind,
    recordsFileText({ file: failure.folder }),
    `${quoted({ text: failure.name })}:`,
    "no repository path can hold that name; rename it",
  ],
};

const HONE_RECORDS_FAILURE_FIELDS: FailureFieldsTable<HoneRecordsFailure> = {
  "records-folder": ({ failure }) =>
    mapFailureToFields({
      table: RECORDS_FOLDER_FAILURE_FIELDS,
      wording: { failure: failure.failure },
    }),
  "records-documents": ({ failure }) => [
    RECORDS_REFUSED,
    failure.refusals.map((refusal) => mapDocumentRefusalToText({ refusal })).join("; "),
  ],
};

export const mapHoneRecordsFailureToFields = (request: {
  readonly failure: HoneRecordsFailure;
}): readonly string[] =>
  mapFailureToFields({ table: HONE_RECORDS_FAILURE_FIELDS, wording: request });
