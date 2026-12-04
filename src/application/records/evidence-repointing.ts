import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import { mapLocationsToChangedFields } from "../../domain/records/hone-records/evidence-repointing.ts";
import type {
  AuthorisedLocation,
  RecordPlace,
  RecordsAtBase,
  RecordsDocument,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import type { RecordAddition } from "../../domain/records/hone-records/records-edit.ts";
import { mapRefusedToRefusalsAt } from "../../domain/records/hone-records/refusals-at-place.ts";
import type { Result } from "../../domain/result.ts";
import type { AuthoriseRequest, EvidenceRepointing } from "../ports/authorising.ts";
import type { RecordsEditFailure, RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import { createAuthorisedAddition } from "./authorised-addition.ts";

export type EvidenceRepointingPorts = {
  readonly recordsReader: Pick<RecordsReader, "recordsReadingOf">;
  readonly recordsEditor: Pick<
    RecordsEditor,
    "documentsWithAdded" | "placeOfAddition" | "replaceRecord"
  >;
};

type Repointing = EvidenceRepointingPorts & {
  readonly documents: readonly RecordsDocument[];
  readonly catalogue: SymptomCatalogue;
};

type Repointed = Result<EvidenceRepointing, RecordsEditFailure>;

const UNMEASURED_BASE: RecordsAtBase = { measured: "no", base: { state: "not-given" } };

const NOT_HELD: Repointed = { outcome: "ok", value: { judged: "not-held" } };

const readEdited = (
  request: Repointing & { readonly edited: readonly RecordsDocument[] },
): Result<RecordsReading, RecordsEditFailure> => {
  const editedFiles = new Set(request.edited.map((document) => document.file));
  const reading = request.recordsReader.recordsReadingOf({
    documents: [
      ...request.documents.filter((document) => !editedFiles.has(document.file)),
      ...request.edited,
    ],
    catalogue: request.catalogue,
    base: UNMEASURED_BASE,
  });
  return reading.outcome === "failed"
    ? { outcome: "failed", error: { kind: "records-documents", refusals: reading.error } }
    : reading;
};

const readLocationAt = (request: {
  readonly reading: RecordsReading;
  readonly place: RecordPlace;
}): AuthorisedLocation | undefined =>
  request.reading.records.flatMap(({ place, record }) =>
    place.file === request.place.file &&
    place.index === request.place.index &&
    record.kind === "authorised-location"
      ? [record]
      : [],
  )[0];

const repointHeld = (
  request: Repointing & {
    readonly held: AuthorisedLocation;
    readonly place: RecordPlace;
    readonly entry: RecordAddition["entry"];
  },
): Repointed => {
  const replaced = request.recordsEditor.replaceRecord({
    documents: request.documents,
    replacement: { place: request.place, entry: request.entry },
  });
  if (replaced.outcome === "failed") {
    return replaced;
  }
  const reading = readEdited({ ...request, edited: replaced.value });
  if (reading.outcome === "failed") {
    return reading;
  }
  const refusals = mapRefusedToRefusalsAt({ refused: reading.value.refused, place: request.place });
  const given = readLocationAt({ reading: reading.value, place: request.place });
  if (refusals.length > 0 || given === undefined) {
    return { outcome: "ok", value: { judged: "refused", refusals } };
  }
  const changed = mapLocationsToChangedFields({ held: request.held, given });
  const kept = changed.filter((field) => field.role === "kept");
  if (kept.length > 0) {
    return {
      outcome: "ok",
      value: { judged: "not-repointable", differing: kept.map((field) => field.path) },
    };
  }
  return {
    outcome: "ok",
    value:
      changed.length === 0
        ? { judged: "already-held", heldIn: request.place.file }
        : {
            judged: "repointed",
            edit: { write: replaced.value, remove: [] },
            place: request.place,
          },
  };
};

export const createEvidenceRepointing = (
  request: Repointing & { readonly request: AuthoriseRequest },
): Repointed => {
  const addition = createAuthorisedAddition({ request: request.request });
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
  const reading = readEdited({ ...request, edited: added.value });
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
  const [first] = refusals;
  if (first === undefined) {
    return NOT_HELD;
  }
  if (refusals.length > 1 || first.kind !== "duplicate") {
    return { outcome: "ok", value: { judged: "refused", refusals } };
  }
  const held = readLocationAt({ reading: reading.value, place: first.of });
  return held === undefined
    ? NOT_HELD
    : repointHeld({ ...request, held, place: first.of, entry: addition.value.entry });
};
