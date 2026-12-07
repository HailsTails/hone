import type { RecordRefusal } from "../../domain/records/hone-records/hone-record.ts";
import type { RecordAddition } from "../../domain/records/hone-records/records-edit.ts";
import { createNamedRecordsFileUnderRoot } from "../../domain/records/hone-records/records-layout.ts";
import { symptomNameOf } from "../../domain/records/record-address.ts";
import type { Result } from "../../domain/result.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";

const createEntry = (request: { readonly request: AuthoriseRequest }): RecordAddition["entry"] => {
  const {
    answers,
    file,
    outsideParty,
    targetType,
    case: caseName,
    owes,
    whys,
    rootCause,
    rootEvidence,
    readback,
    owner,
  } = request.request;
  return {
    answers: answers.name,
    file,
    ...(outsideParty === undefined ? {} : { outsideParty }),
    ...(targetType === undefined ? {} : { targetType }),
    case: caseName,
    owes,
    whyChain: { whys, rootCause, rootEvidence, readback, owner },
  };
};

export const createAuthorisedAddition = (request: {
  readonly request: AuthoriseRequest;
}): Result<RecordAddition, RecordRefusal> => {
  const { answers } = request.request;
  const file = createNamedRecordsFileUnderRoot({
    ruleSet: answers.ruleSet,
    kind: "authorised-locations",
    name: symptomNameOf({ address: answers.name }),
  });
  return file.outcome === "failed"
    ? file
    : { outcome: "ok", value: { file: file.value, entry: createEntry(request) } };
};
