import { SPECIFICS, type Specific } from "../../language-layer/specifics.ts";
import type { Result } from "../../result.ts";
import { sameOwnedName } from "../../rule-set/rule-set-identity.ts";
import type {
  AuthorisedBinding,
  BoundValues,
  AuthorisedLocation,
  Debt,
  HoneRecord,
  OutsideParty,
  PlacedRecord,
  RecordPlace,
  RecordReach,
} from "./hone-record.ts";

export type Sameness = "same" | "different";

const isSameOutsideParty = (request: {
  readonly left: OutsideParty;
  readonly right: OutsideParty;
}): Sameness => {
  const { left, right } = request;
  switch (left.kind) {
    case "package":
      return right.kind === "package" && right.dependency === left.dependency
        ? "same"
        : "different";
    case "scheme-module":
      return right.kind === "scheme-module" && right.specifier === left.specifier
        ? "same"
        : "different";
    case "scheme":
      return right.kind === "scheme" && right.scheme === left.scheme ? "same" : "different";
  }
};

export const mapFlaggedNamesToSameness = (request: {
  readonly left: readonly string[];
  readonly right: readonly string[];
}): Sameness =>
  request.left.every((name) => request.right.includes(name)) &&
  request.right.every((name) => request.left.includes(name))
    ? "same"
    : "different";

type SpecificSameness = {
  readonly [Bound in Specific]: (request: {
    readonly left: BoundValues<OutsideParty>[Bound];
    readonly right: BoundValues<OutsideParty>[Bound];
  }) => Sameness;
};

const SPECIFIC_SAMENESS: SpecificSameness = {
  "outside-party": isSameOutsideParty,
  "target-type": ({ left, right }) => (left === right ? "same" : "different"),
  "flagged-name": mapFlaggedNamesToSameness,
  pattern: ({ left, right }) => (left === right ? "same" : "different"),
  "referenced-from": ({ left, right }) => (left === right ? "same" : "different"),
};

const mapSpecificToSameness = <Bound extends Specific>(request: {
  readonly specific: Bound;
  readonly left: AuthorisedBinding;
  readonly right: AuthorisedBinding;
}): Sameness => {
  const left = request.left[request.specific];
  const right = request.right[request.specific];
  if (left === undefined || right === undefined) {
    return left === right ? "same" : "different";
  }
  return SPECIFIC_SAMENESS[request.specific]({ left, right });
};

const sameBinding = (request: {
  readonly left: AuthorisedBinding;
  readonly right: AuthorisedBinding;
}): Sameness =>
  SPECIFICS.every((specific) => mapSpecificToSameness({ ...request, specific }) === "same")
    ? "same"
    : "different";

const sameReach = (request: {
  readonly left: RecordReach;
  readonly right: RecordReach;
}): Sameness => {
  const { left, right } = request;
  switch (left.reaches) {
    case "whole-symptom":
      return right.reaches === "whole-symptom" ? "same" : "different";
    case "one-check":
      return right.reaches === "one-check" && right.check.name === left.check.name
        ? "same"
        : "different";
    case "unknown-check":
      return right.reaches === "unknown-check" && right.check === left.check ? "same" : "different";
  }
};

const sameSymptomSite = (request: {
  readonly left: Debt | AuthorisedLocation;
  readonly right: Debt | AuthorisedLocation;
}): Sameness => {
  const { left, right } = request;
  return sameOwnedName({ left: left.symptom, right: right.symptom }) === "same" &&
    sameReach({ left: left.reach, right: right.reach }) === "same" &&
    right.file === left.file
    ? "same"
    : "different";
};

const sameAuthorisedLocation = (request: {
  readonly left: AuthorisedLocation;
  readonly right: HoneRecord;
}): Sameness => {
  const { left, right } = request;
  return right.kind === "authorised-location" &&
    sameSymptomSite({ left, right }) === "same" &&
    sameBinding({ left: left.holding.binding, right: right.holding.binding }) === "same"
    ? "same"
    : "different";
};

export const sameRecordIdentity = (request: {
  readonly left: HoneRecord;
  readonly right: HoneRecord;
}): Sameness => {
  const { left, right } = request;
  switch (left.kind) {
    case "debt":
      return right.kind === "debt" ? sameSymptomSite({ left, right }) : "different";
    case "authorised-location":
      return sameAuthorisedLocation({ left, right });
    case "deviation":
      return right.kind === "deviation" &&
        sameOwnedName({ left: left.recipe, right: right.recipe }) === "same" &&
        right.file === left.file
        ? "same"
        : "different";
    case "dependency-record":
      return right.kind === "dependency-record" && right.dependency === left.dependency
        ? "same"
        : "different";
  }
};

export type IdentityPlace = `file:${string}` | `dependency:${string}`;

export const mapRecordToIdentityPlace = (request: {
  readonly record: HoneRecord;
}): IdentityPlace => {
  const { record } = request;
  switch (record.kind) {
    case "debt":
    case "authorised-location":
    case "deviation":
      return `file:${record.file}`;
    case "dependency-record":
      return `dependency:${record.dependency}`;
  }
};

export const createUniqueRecord = (request: {
  readonly placed: PlacedRecord;
  readonly earlier: readonly PlacedRecord[];
}): Result<PlacedRecord, { readonly kind: "duplicate"; readonly of: RecordPlace }> => {
  const { placed } = request;
  const first = request.earlier.find(
    (candidate) => sameRecordIdentity({ left: candidate.record, right: placed.record }) === "same",
  );
  return first === undefined
    ? { outcome: "ok", value: placed }
    : { outcome: "failed", error: { kind: "duplicate", of: first.place } };
};
