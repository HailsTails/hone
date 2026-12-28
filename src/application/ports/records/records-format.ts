import type { MappedRecordsDocument } from "../../../domain/records/upgrade/records-mapping.ts";
import type { CarriedEntry, WrittenRecordsDocument } from "./written-records.ts";

export type RecordsFormat = {
  readonly mapUpgradedToWritten: (request: {
    readonly document: MappedRecordsDocument<CarriedEntry>;
  }) => WrittenRecordsDocument;
  readonly mapDocumentToText: (request: { readonly document: unknown }) => string;
};
