import type { RecordsFormat } from "../../../application/ports/records/records-format.ts";
import type {
  CarriedEntry,
  WrittenRecordsDocument,
} from "../../../application/ports/records/written-records.ts";
import { RECORDS_VERSION } from "../../../domain/records/hone-records/records-layout.ts";
import type { UpgradedRecord } from "../../../domain/records/upgrade/records-mapping.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import type { WrittenUpgradedRecord } from "../records-wire.ts";

const JSON_INDENT = 2;

export const createRecordsDocument = (request: {
  readonly file: RepoPath;
  readonly records: readonly ReadonlyJsonValue[];
}): WrittenRecordsDocument => ({
  file: request.file,
  document: { version: RECORDS_VERSION, records: request.records },
});

export const mapDocumentToText = (request: { readonly document: unknown }): string =>
  `${JSON.stringify(request.document, null, JSON_INDENT)}\n`;

const mapUpgradedRecordToEntry = (request: {
  readonly record: UpgradedRecord<CarriedEntry>;
}): WrittenUpgradedRecord => {
  const { record } = request;
  switch (record.kind) {
    case "stated-debt":
      return record.note === undefined
        ? { answers: record.answers, file: record.file }
        : { answers: record.answers, file: record.file, note: record.note };
    case "carried":
      return record.outsideParty === undefined
        ? { answers: record.answers, file: record.file, carried: record.carried }
        : {
            answers: record.answers,
            file: record.file,
            outsideParty: record.outsideParty,
            carried: record.carried,
          };
  }
};

export const RECORDS_FORMAT: RecordsFormat = {
  mapUpgradedToWritten: ({ document }) =>
    createRecordsDocument({
      file: document.file,
      records: document.records.map((record) => mapUpgradedRecordToEntry({ record })),
    }),
  mapDocumentToText,
};
