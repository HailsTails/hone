import type { Result } from "../../domain/result.ts";
import type { AuthoriseRequest, Authorising } from "../ports/authorising.ts";
import type { RecordsEditFailure } from "../ports/records/records-source.ts";
import {
  type AdditionJudgement,
  type AdditionJudgingPorts,
  createAdditionJudgement,
  type ReadRecords,
} from "./addition-judgement.ts";

export type AuthorisingPorts = AdditionJudgingPorts;

const mapJudgementToAuthorising = (request: {
  readonly judgement: AdditionJudgement;
}): Authorising => {
  const { judgement } = request;
  switch (judgement.judged) {
    case "new":
      return { judged: "accepted", edit: { write: judgement.written, remove: [], removed: [] } };
    case "held":
      return { judged: "already-held", heldIn: judgement.place.file };
    case "refused":
      return judgement;
  }
};

export const createAuthorising = (
  request: AuthorisingPorts & ReadRecords & { readonly request: AuthoriseRequest },
): Result<Authorising, RecordsEditFailure> => {
  const judgement = createAdditionJudgement(request);
  return judgement.outcome === "failed"
    ? judgement
    : { outcome: "ok", value: mapJudgementToAuthorising({ judgement: judgement.value }) };
};
