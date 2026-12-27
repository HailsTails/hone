import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { RefusedRecord, StatedIdentity } from "./hone-record.ts";
import { mapFlaggedNamesToSameness, type Sameness } from "./record-identity.ts";
import type { RecordedReach } from "./recorded-reach.ts";

type Statement = { readonly file: RepoPath; readonly stated: StatedIdentity };

const mapFileToFolder = (file: RepoPath): string => file.slice(0, file.lastIndexOf("/") + 1);

const mapReachesToSameness = (request: {
  readonly left: RecordedReach;
  readonly right: RecordedReach;
}): Sameness => {
  const { left, right } = request;
  const checksDiffer =
    left.reaches === "one-check" && right.reaches === "one-check" && left.check !== right.check;
  return left.symptom === right.symptom && !checksDiffer ? "same" : "different";
};

const mapAnswersToSameness = (request: {
  readonly refused: Statement;
  readonly given: Statement;
}): Sameness => {
  const { refused, given } = request;
  if (mapFileToFolder(refused.file) !== mapFileToFolder(given.file)) {
    return "different";
  }
  if (refused.stated.answers === undefined || given.stated.answers === undefined) {
    return refused.file === given.file ? "same" : "different";
  }
  return mapReachesToSameness({ left: refused.stated.answers, right: given.stated.answers });
};

const mapTextsToSameness = (request: {
  readonly left: string | undefined;
  readonly right: string | undefined;
}): Sameness =>
  request.left === undefined || request.right === undefined || request.left === request.right
    ? "same"
    : "different";

const mapNamesToSameness = (request: {
  readonly left: readonly string[] | undefined;
  readonly right: readonly string[] | undefined;
}): Sameness =>
  request.left === undefined || request.right === undefined
    ? "same"
    : mapFlaggedNamesToSameness({ left: request.left, right: request.right });

const mapStatementsToSameness = (request: {
  readonly refused: Statement;
  readonly given: Statement;
}): Sameness => {
  const left = request.refused.stated;
  const right = request.given.stated;
  return [
    mapAnswersToSameness(request),
    mapTextsToSameness({ left: left.file, right: right.file }),
    mapTextsToSameness({ left: left.outsideParty, right: right.outsideParty }),
    mapTextsToSameness({ left: left.targetType, right: right.targetType }),
    mapTextsToSameness({ left: left.pattern, right: right.pattern }),
    mapNamesToSameness({ left: left.flaggedNames, right: right.flaggedNames }),
  ].every((sameness) => sameness === "same")
    ? "same"
    : "different";
};

export const mapRefusedToThoseAt = (request: {
  readonly refused: readonly RefusedRecord[];
  readonly given: Statement;
}): readonly RefusedRecord[] =>
  request.refused.filter(
    ({ place, stated }) =>
      stated !== undefined &&
      mapStatementsToSameness({
        refused: { file: place.file, stated },
        given: request.given,
      }) === "same",
  );
