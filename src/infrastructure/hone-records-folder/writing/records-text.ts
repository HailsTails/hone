import type { RecordsFormat } from "../../../application/ports/records/records-format.ts";
import type { WrittenRecordsDocument } from "../../../domain/records/hone-records/hone-record.ts";
import { RECORDS_VERSION } from "../../../domain/records/hone-records/records-layout.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";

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

export const RECORDS_FORMAT: RecordsFormat = { mapDocumentToText };
