import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import { mapLocationsToChangedFields } from "../../domain/records/hone-records/evidence-repointing.ts";
import type {
  AuthorisedLocation,
  RecordPlace,
  RecordsDocument,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import type { RecordAddition } from "../../domain/records/hone-records/records-edit.ts";
import { mapRefusedToRefusalsAt } from "../../domain/records/hone-records/refusals-at-place.ts";
import type { Result } from "../../domain/result.ts";
import type { AuthoriseRequest, EvidenceRepointing } from "../ports/authorising.ts";
import type { RecordsEditFailure, RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsContent } from "../ports/records/records-reader.ts";
import {
  type AdditionJudgingPorts,
  createAdditionJudgement,
  readEditedRecords,
} from "./addition-judgement.ts";

export type EvidenceRepointingPorts = AdditionJudgingPorts & {
  readonly recordsEditor: Pick<RecordsEditor, "replaceRecord">;
};

type Repointing = EvidenceRepointingPorts & {
  readonly documents: readonly RecordsDocument[];
  readonly catalogue: SymptomCatalogue;
  readonly content: RecordsContent;
};

type Repointed = Result<EvidenceRepointing, RecordsEditFailure>;

const NOT_HELD: EvidenceRepointing = { judged: "not-held" };

const mapReadingToLocationAt = (request: {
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

const mapLocationsToRepointing = (request: {
  readonly held: AuthorisedLocation;
  readonly given: AuthorisedLocation;
  readonly place: RecordPlace;
  readonly replaced: readonly RecordsDocument[];
}): EvidenceRepointing => {
  const changed = mapLocationsToChangedFields(request);
  const kept = changed.filter((field) => field.role === "kept");
  if (kept.length > 0) {
    return { judged: "not-repointable", differing: kept.map((field) => field.path) };
  }
  return changed.length === 0
    ? { judged: "already-held", heldIn: request.place.file }
    : { judged: "repointed", edit: { write: request.replaced, remove: [] }, place: request.place };
};

const repointHeld = (
  request: Repointing & {
    readonly held: AuthorisedLocation;
    readonly place: RecordPlace;
    readonly addition: RecordAddition;
  },
): Repointed => {
  const replaced = request.recordsEditor.replaceRecord({
    documents: request.documents,
    replacement: { place: request.place, entry: request.addition.entry },
  });
  if (replaced.outcome === "failed") {
    return replaced;
  }
  const reading = readEditedRecords({ ...request, edited: replaced.value });
  if (reading.outcome === "failed") {
    return reading;
  }
  const refusals = mapRefusedToRefusalsAt({ refused: reading.value.refused, place: request.place });
  if (refusals.length > 0) {
    return { outcome: "ok", value: { judged: "refused", refusals } };
  }
  const given = mapReadingToLocationAt({ reading: reading.value, place: request.place });
  return {
    outcome: "ok",
    value:
      given === undefined
        ? NOT_HELD
        : mapLocationsToRepointing({ ...request, given, replaced: replaced.value }),
  };
};

export const createEvidenceRepointing = (
  request: Repointing & { readonly request: AuthoriseRequest },
): Repointed => {
  const judgement = createAdditionJudgement(request);
  if (judgement.outcome === "failed") {
    return judgement;
  }
  switch (judgement.value.judged) {
    case "new":
      return { outcome: "ok", value: NOT_HELD };
    case "refused":
      return { outcome: "ok", value: judgement.value };
    case "held": {
      const { place, reading, addition } = judgement.value;
      const held = mapReadingToLocationAt({ reading, place });
      return held === undefined
        ? { outcome: "ok", value: NOT_HELD }
        : repointHeld({ ...request, held, place, addition });
    }
  }
};
