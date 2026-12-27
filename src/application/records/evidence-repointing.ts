import { mapHoldingsToChangedFields } from "../../domain/records/hone-records/evidence-repointing.ts";
import type {
  AuthorisedHolding,
  RecordPlace,
  RecordsDocument,
  RecordsReading,
  StatedHolding,
} from "../../domain/records/hone-records/hone-record.ts";
import { mapTextToRecordedReach } from "../../domain/records/hone-records/recorded-reach.ts";
import type { RecordAddition } from "../../domain/records/hone-records/records-edit.ts";
import { mapRefusedToRefusalsAt } from "../../domain/records/hone-records/refusals-at-place.ts";
import { mapRefusedToThoseAt } from "../../domain/records/hone-records/refused-at-location.ts";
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
  readonly recordsEditor: Pick<RecordsEditor, "replaceEvidence">;
};

type Repointing = EvidenceRepointingPorts & {
  readonly documents: readonly RecordsDocument[];
  readonly content: RecordsContent;
};

type Repointed = Result<EvidenceRepointing, RecordsEditFailure>;

const NOT_HELD: EvidenceRepointing = { judged: "not-held" };

const mapReadingToHoldingAt = (request: {
  readonly reading: RecordsReading;
  readonly place: RecordPlace;
}): AuthorisedHolding | undefined =>
  request.reading.records.flatMap(({ place, record }) =>
    place.file === request.place.file &&
    place.index === request.place.index &&
    record.kind === "authorised-location"
      ? [record.holding]
      : [],
  )[0];

const mapReadingToUnheld = (request: {
  readonly reading: RecordsReading;
  readonly addition: RecordAddition;
  readonly request: AuthoriseRequest;
}): EvidenceRepointing => {
  const { answers, file, outsideParty, targetType, flaggedNames, pattern } = request.request;
  const refused = mapRefusedToThoseAt({
    refused: request.reading.refused,
    given: {
      file: request.addition.file,
      stated: {
        answers: mapTextToRecordedReach({ text: answers.name }),
        file,
        outsideParty,
        targetType,
        flaggedNames,
        pattern,
      },
    },
  });
  return refused.length === 0 ? NOT_HELD : { judged: "held-refused", refused };
};

const createRepointed = (
  request: Repointing & {
    readonly held: StatedHolding;
    readonly given: StatedHolding;
    readonly place: RecordPlace;
  },
): Repointed => {
  const changed = mapHoldingsToChangedFields(request);
  const kept = changed.filter((field) => field.role === "kept");
  if (kept.length > 0) {
    return {
      outcome: "ok",
      value: { judged: "not-repointable", differing: kept.map((field) => field.path) },
    };
  }
  if (changed.length === 0) {
    return { outcome: "ok", value: { judged: "already-held", heldIn: request.place.file } };
  }
  const replaced = request.recordsEditor.replaceEvidence({
    documents: request.documents,
    replacement: { place: request.place, evidence: request.given.whyChain },
  });
  return replaced.outcome === "failed"
    ? replaced
    : {
        outcome: "ok",
        value: {
          judged: "repointed",
          edit: { write: replaced.value, remove: [] },
          place: request.place,
        },
      };
};

const createHeldRepointing = (
  request: Repointing & {
    readonly held: StatedHolding;
    readonly place: RecordPlace;
    readonly addition: RecordAddition;
  },
): Repointed => {
  const alone = request.recordsEditor.documentsWithAdded({
    documents: [],
    additions: [request.addition],
  });
  if (alone.outcome === "failed") {
    return alone;
  }
  const reading = readEditedRecords({ ...request, documents: [], edited: alone.value });
  if (reading.outcome === "failed") {
    return reading;
  }
  const place = request.recordsEditor.placeOfAddition({
    documents: [],
    addition: request.addition,
  });
  const given = mapReadingToHoldingAt({ reading: reading.value, place });
  return given?.held === "stated"
    ? createRepointed({ ...request, given })
    : {
        outcome: "ok",
        value: {
          judged: "refused",
          refusals: mapRefusedToRefusalsAt({ refused: reading.value.refused, place }),
        },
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
      return {
        outcome: "ok",
        value: mapReadingToUnheld({ ...judgement.value, request: request.request }),
      };
    case "refused":
      return { outcome: "ok", value: judgement.value };
    case "held": {
      const { place, reading, addition } = judgement.value;
      const held = mapReadingToHoldingAt({ reading, place });
      if (held === undefined) {
        return { outcome: "ok", value: NOT_HELD };
      }
      return held.held === "carried"
        ? { outcome: "ok", value: { judged: "held-carried", place } }
        : createHeldRepointing({ ...request, held, place, addition });
    }
  }
};
