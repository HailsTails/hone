import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsDocument } from "../../domain/records/hone-records/hone-record.ts";
import type { Result } from "../../domain/result.ts";
import type { AuthoriseRequest, Authorising } from "../ports/authorising.ts";
import type { RecordsEditFailure } from "../ports/records/records-editor.ts";
import type { RecordsContent } from "../ports/records/records-reader.ts";
import {
  type AdditionJudgement,
  type AdditionJudgingPorts,
  createAdditionJudgement,
} from "./addition-judgement.ts";

export type AuthorisingPorts = AdditionJudgingPorts;

const mapJudgementToAuthorising = (request: {
  readonly judgement: AdditionJudgement;
}): Authorising => {
  const { judgement } = request;
  switch (judgement.judged) {
    case "new":
      return { judged: "accepted", edit: { write: judgement.written, remove: [] } };
    case "held":
      return { judged: "already-held", heldIn: judgement.place.file };
    case "refused":
      return judgement;
  }
};

export const createAuthorising = (
  request: AuthorisingPorts & {
    readonly request: AuthoriseRequest;
    readonly documents: readonly RecordsDocument[];
    readonly catalogue: SymptomCatalogue;
    readonly content: RecordsContent;
  },
): Result<Authorising, RecordsEditFailure> => {
  const judgement = createAdditionJudgement(request);
  return judgement.outcome === "failed"
    ? judgement
    : { outcome: "ok", value: mapJudgementToAuthorising({ judgement: judgement.value }) };
};
