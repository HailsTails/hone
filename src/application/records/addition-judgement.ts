import type {
  RecordPlace,
  RecordRefusal,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import {
  mapAdditionsToDocuments,
  mapAdditionToPlace,
  type RecordAddition,
  type RecordsDocument,
} from "../../domain/records/hone-records/records-edit.ts";
import { mapRefusedToRefusalsAt } from "../../domain/records/hone-records/refusals-at-place.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsContent } from "../ports/records/records-reader.ts";
import type { HeldRecords, RecordsEditFailure } from "../ports/records/records-source.ts";
import type { RecordsAtBase } from "../ports/records/written-records.ts";
import { createAuthorisedAddition } from "./authorised-addition.ts";

export type AdditionJudgingPorts = { readonly recordsFolder: RepoPath };

export type ReadRecords = {
  readonly records: Pick<HeldRecords, "mapDocumentsToReading">;
  readonly documents: readonly RecordsDocument[];
  readonly content: RecordsContent;
};

export type AdditionJudgement =
  | {
      readonly judged: "new";
      readonly written: readonly RecordsDocument[];
      readonly reading: RecordsReading;
      readonly addition: RecordAddition;
    }
  | {
      readonly judged: "held";
      readonly place: RecordPlace;
      readonly reading: RecordsReading;
      readonly addition: RecordAddition;
    }
  | { readonly judged: "refused"; readonly refusals: readonly RecordRefusal[] };

const UNMEASURED_BASE: RecordsAtBase = { measured: "no", base: { state: "not-given" } };

export const readEditedRecords = (
  request: ReadRecords & { readonly edited: readonly RecordsDocument[] },
): Result<RecordsReading, RecordsEditFailure> => {
  const editedFiles = new Set(request.edited.map((document) => document.file));
  const reading = request.records.mapDocumentsToReading({
    documents: [
      ...request.documents.filter((document) => !editedFiles.has(document.file)),
      ...request.edited,
    ],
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
  const { refusals, written, reading, addition } = request;
  const [first] = refusals;
  if (first === undefined) {
    return { judged: "new", written, reading, addition };
  }
  return refusals.length === 1 && first.kind === "duplicate"
    ? { judged: "held", place: first.of, reading, addition }
    : { judged: "refused", refusals };
};

export const createAdditionJudgement = (
  request: AdditionJudgingPorts & ReadRecords & { readonly request: AuthoriseRequest },
): Result<AdditionJudgement, RecordsEditFailure> => {
  const addition = createAuthorisedAddition({
    request: request.request,
    recordsFolder: request.recordsFolder,
  });
  if (addition.outcome === "failed") {
    return { outcome: "ok", value: { judged: "refused", refusals: [addition.error] } };
  }
  const added = mapAdditionsToDocuments({
    documents: request.documents,
    additions: [addition.value],
  });
  const reading = readEditedRecords({ ...request, edited: added });
  if (reading.outcome === "failed") {
    return reading;
  }
  const refusals = mapRefusedToRefusalsAt({
    refused: reading.value.refused,
    place: mapAdditionToPlace({
      documents: request.documents,
      addition: addition.value,
    }),
  });
  return {
    outcome: "ok",
    value: mapRefusalsToJudgement({
      refusals,
      written: added,
      reading: reading.value,
      addition: addition.value,
    }),
  };
};
