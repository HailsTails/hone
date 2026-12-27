import type { ClauseAddress } from "../../../src/domain/rule-set/upgrade/clause-address-types.ts";
import {
  createClauseIndex,
  readClauseEntry,
} from "../../../src/domain/rule-set/upgrade/clause-address.ts";
import type {
  CatalogueFile,
  SymptomWire,
} from "../../../src/infrastructure/content-files/symptom-catalogues/symptom-catalogue-wire.ts";

export type CheckToday = "reuse" | "partial" | "only review" | "review" | "new";

type Sight = CatalogueFile["clauses"][number]["sight"];

const symptomsSeenBy = (request: { readonly sight: Sight }): readonly string[] => {
  const { sight } = request;
  switch (sight.kind) {
    case "one-symptom":
      return [sight.symptom];
    case "symptom-by-form":
      return sight.forms.map((form) => form.symptom);
    case "method":
      return sight.outcomeSeenBy;
    case "outside-the-cases":
      return [];
  }
};

const mapSymptomToReview = (request: {
  readonly file: CatalogueFile;
  readonly symptom: SymptomWire;
}): "a review clause" | "no review clause" => {
  const checkedClauses = createClauseIndex({
    entries: request.file.checks.flatMap(
      ({ clause }): readonly (readonly [ClauseAddress, ClauseAddress])[] =>
        clause === undefined ? [] : [[clause, clause]],
    ),
  });
  return request.file.clauses.some(
    (entry) =>
      readClauseEntry({ index: checkedClauses, clause: entry.clause }) === undefined &&
      symptomsSeenBy({ sight: entry.sight }).includes(request.symptom.name),
  )
    ? "a review clause"
    : "no review clause";
};

export const checkTodayOf = (request: {
  readonly file: CatalogueFile;
  readonly symptom: SymptomWire;
}): CheckToday => {
  const checks = request.file.checks.filter((check) => check.symptom === request.symptom.name);
  if (checks.length > 0) {
    return checks.every((check) => check.misses !== undefined) ? "partial" : "reuse";
  }
  if (request.symptom.seenBy[0] === "person") {
    return "only review";
  }
  return mapSymptomToReview(request) === "a review clause" ? "review" : "new";
};
