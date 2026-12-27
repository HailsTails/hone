import type { RecordRefusal } from "../../domain/records/hone-records/hone-record.ts";
import type {
  NewAuthorisedLocation,
  RecordAddition,
} from "../../domain/records/hone-records/records-edit.ts";
import { createNamedRecordsFile } from "../../domain/records/hone-records/records-layout.ts";
import { symptomNameOf } from "../../domain/records/record-address.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { AuthoriseRequest } from "../ports/authorising.ts";

const createNewLocation = (request: {
  readonly request: AuthoriseRequest;
}): NewAuthorisedLocation => {
  const {
    answers,
    file,
    outsideParty,
    targetType,
    flaggedNames,
    pattern,
    case: caseName,
    owes,
    whys,
    rootCause,
    rootEvidence,
    readback,
    owner,
  } = request.request;
  return {
    kind: "authorised-location",
    answers: answers.name,
    file,
    ...(outsideParty === undefined ? {} : { outsideParty }),
    ...(targetType === undefined ? {} : { targetType }),
    ...(flaggedNames === undefined ? {} : { flaggedNames }),
    ...(pattern === undefined ? {} : { pattern }),
    case: caseName,
    owes,
    whyChain: { whys, rootCause, rootEvidence, readback, owner },
  };
};

export const createAuthorisedAddition = (request: {
  readonly request: AuthoriseRequest;
  readonly recordsFolder: RepoPath;
}): Result<RecordAddition, RecordRefusal> => {
  const { answers } = request.request;
  const file = createNamedRecordsFile({
    recordsFolder: request.recordsFolder,
    ruleSet: answers.ruleSet,
    kind: "authorised-locations",
    name: symptomNameOf({ address: answers.name }),
  });
  return file.outcome === "failed"
    ? file
    : { outcome: "ok", value: { file: file.value, record: createNewLocation(request) } };
};
