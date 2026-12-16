import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type {
  RecordPlace,
  RecordRefusal,
  RecordsAtBase,
  RecordsDocument,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import type { RecordAddition } from "../../domain/records/hone-records/records-edit.ts";
import { mapRefusedToRefusalsAt } from "../../domain/records/hone-records/refusals-at-place.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditFailure, RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsContent, RecordsReader } from "../ports/records/records-reader.ts";
import { createAuthorisedAddition } from "./authorised-addition.ts";

export type AdditionJudgingPorts = {
  readonly recordsFolder: RepoPath;
  readonly recordsReader: Pick<RecordsReader, "recordsReadingOf">;
  readonly recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "placeOfAddition">;
};

type HeldRecords = {
  readonly recordsReader: Pick<RecordsReader, "recordsReadingOf">;
  readonly documents: readonly RecordsDocument[];
  readonly catalogue: SymptomCatalogue;
  readonly content: RecordsContent;
};

export type AdditionJudgement =
  | { readonly judged: "new"; readonly written: readonly RecordsDocument[] }
  | {
      readonly judged: "held";
      readonly place: RecordPlace;
      readonly reading: RecordsReading;
      readonly addition: RecordAddition;
    }
  | { readonly judged: "refused"; readonly refusals: readonly RecordRefusal[] };

const UNMEASURED_BASE: RecordsAtBase = { measured: "no", base: { state: "not-given" } };

export const readEditedRecords = (
  request: HeldRecords & { readonly edited: readonly RecordsDocument[] },
): Result<RecordsReading, RecordsEditFailure> => {
  const editedFiles = new Set(request.edited.map((document) => document.file));
  const reading = request.recordsReader.recordsReadingOf({
    documents: [
      ...request.documents.filter((document) => !editedFiles.has(document.file)),
      ...request.edited,
    ],
    catalogue: request.catalogue,
    content: request.content,
    base: UNMEASURED_BASE,
  });
  return reading.outcome === "failed"
    ? { outcome: "failed", error: { kind: "records-documents", refusals: reading.error } }
    : reading;
};

const mapRefusalsToJudgement = (request: {
  readonly refusals: readonly RecordRefusal[];
  readonly written: readonly RecordsDocument[];
  readonly reading: RecordsReading;
  readonly addition: RecordAddition;
}): AdditionJudgement => {
  const [first] = request.refusals;
  if (first === undefined) {
    return { judged: "new", written: request.written };
  }
  return request.refusals.length === 1 && first.kind === "duplicate"
    ? { judged: "held", place: first.of, reading: request.reading, addition: request.addition }
    : { judged: "refused", refusals: request.refusals };
};

export const createAdditionJudgement = (
  request: AdditionJudgingPorts & HeldRecords & { readonly request: AuthoriseRequest },
): Result<AdditionJudgement, RecordsEditFailure> => {
  const addition = createAuthorisedAddition({
    request: request.request,
    recordsFolder: request.recordsFolder,
  });
  if (addition.outcome === "failed") {
    return { outcome: "ok", value: { judged: "refused", refusals: [addition.error] } };
  }
  const added = request.recordsEditor.documentsWithAdded({
    documents: request.documents,
    additions: [addition.value],
  });
  if (added.outcome === "failed") {
    return added;
  }
  const reading = readEditedRecords({ ...request, edited: added.value });
  if (reading.outcome === "failed") {
    return reading;
  }
  const refusals = mapRefusedToRefusalsAt({
    refused: reading.value.refused,
    place: request.recordsEditor.placeOfAddition({
      documents: request.documents,
      addition: addition.value,
    }),
  });
  return {
    outcome: "ok",
    value: mapRefusalsToJudgement({
      refusals,
      written: added.value,
      reading: reading.value,
      addition: addition.value,
    }),
  };
};
