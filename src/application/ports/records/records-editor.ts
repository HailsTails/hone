import type {
  RecordPlace,
  RecordsDocument,
  RecordsDocumentRefusal,
} from "../../../domain/records/hone-records/hone-record.ts";
import type {
  EvidenceReplacement,
  RecordAddition,
  RecordRecount,
  RecordRepointing,
  RecordsEdit,
} from "../../../domain/records/hone-records/records-edit.ts";
import type { Result } from "../../../domain/result.ts";

export type RecordsEditFailure = {
  readonly kind: "records-documents";
  readonly refusals: readonly RecordsDocumentRefusal[];
};

export type RecordsEditor = {
  readonly documentsWithAdded: (request: {
    readonly documents: readonly RecordsDocument[];
    readonly additions: readonly RecordAddition[];
  }) => Result<readonly RecordsDocument[], RecordsEditFailure>;
  readonly placeOfAddition: (request: {
    readonly documents: readonly RecordsDocument[];
    readonly addition: RecordAddition;
  }) => RecordPlace;
  readonly mapRepointingsToDocuments: (request: {
    readonly documents: readonly RecordsDocument[];
    readonly repointings: readonly RecordRepointing[];
  }) => Result<readonly RecordsDocument[], RecordsEditFailure>;
  readonly mapRecountsToDocuments: (request: {
    readonly documents: readonly RecordsDocument[];
    readonly recounts: readonly RecordRecount[];
  }) => Result<readonly RecordsDocument[], RecordsEditFailure>;
  readonly documentsWithRemoved: (request: {
    readonly documents: readonly RecordsDocument[];
    readonly places: readonly RecordPlace[];
  }) => Result<RecordsEdit, RecordsEditFailure>;
  readonly replaceEvidence: (request: {
    readonly documents: readonly RecordsDocument[];
    readonly replacement: EvidenceReplacement;
  }) => Result<readonly RecordsDocument[], RecordsEditFailure>;
};
