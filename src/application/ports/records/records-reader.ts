import type {
  RecordsAtBase,
  RecordsDocument,
  RecordsDocumentRefusal,
  RecordsReading,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { Result } from "../../../domain/result.ts";
import type { RuleSetCatalogue } from "../../../domain/settings/check-choices.ts";

export type RecordsReader = {
  readonly recordsReadingOf: (request: {
    readonly documents: readonly RecordsDocument[];
    readonly catalogues: readonly RuleSetCatalogue[];
    readonly base: RecordsAtBase;
  }) => Result<RecordsReading, readonly RecordsDocumentRefusal[]>;
};
