import type {
  WrittenRecordsDocument,
  RecordsDocumentRefusal,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { Result } from "../../../domain/result.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import { recordsDocumentSchema } from "../records-wire.ts";

export const readEntries = (request: {
  readonly document: WrittenRecordsDocument;
}): Result<readonly ReadonlyJsonValue[], RecordsDocumentRefusal> => {
  const { file, document } = request.document;
  const fields = readDocumentFields({ schema: recordsDocumentSchema, document });
  return fields.outcome === "ok"
    ? { outcome: "ok", value: fields.value.records }
    : { outcome: "failed", error: { kind: "document-refused", file, fields: fields.error } };
};
