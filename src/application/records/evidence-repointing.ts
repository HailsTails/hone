import { mapHoldingsToChangedFields } from "../../domain/records/hone-records/evidence-repointing.ts";
import type {
  AuthorisedHolding,
  RecordPlace,
  RecordsReading,
  StatedHolding,
} from "../../domain/records/hone-records/hone-record.ts";
import { mapTextToRecordedReach } from "../../domain/records/hone-records/recorded-reach.ts";
import {
  mapAdditionsToDocuments,
  mapAdditionToPlace,
  mapEvidenceToDocuments,
  type RecordAddition,
} from "../../domain/records/hone-records/records-edit.ts";
import { mapRefusedToRefusalsAt } from "../../domain/records/hone-records/refusals-at-place.ts";
import { mapRefusedToThoseAt } from "../../domain/records/hone-records/refused-at-location.ts";
import type { Result } from "../../domain/result.ts";
import type { AuthoriseRequest, EvidenceRepointing } from "../ports/authorising.ts";
import type { RecordsEditFailure } from "../ports/records/records-source.ts";
import {
  type AdditionJudgingPorts,
  createAdditionJudgement,
  type ReadRecords,
  readEditedRecords,
} from "./addition-judgement.ts";

export type EvidenceRepointingPorts = AdditionJudgingPorts;

type Repointing = EvidenceRepointingPorts & ReadRecords;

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
  const replaced = mapEvidenceToDocuments({
    documents: request.documents,
    replacement: { place: request.place, evidence: request.given.whyChain },
  });
  return {
    outcome: "ok",
    value: {
      judged: "repointed",
      edit: { write: replaced, remove: [], removed: [] },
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
  const alone = mapAdditionsToDocuments({ documents: [], additions: [request.addition] });
  const reading = readEditedRecords({ ...request, documents: [], edited: alone });
  if (reading.outcome === "failed") {
    return reading;
  }
  const place = mapAdditionToPlace({ documents: [], addition: request.addition });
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
