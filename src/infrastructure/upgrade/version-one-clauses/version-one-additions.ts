import type { ReadCatalogueAdditions } from "../../../application/ports/catalogue-additions.ts";
import { readRuleSetVersionOneNames } from "../version-one-names/version-one-names.ts";
import {
  findClauseFaults,
  findRepeatedClauseForms,
  listReviewOnlyChecks,
} from "./clause-judgements.ts";
import { readPieceSights } from "./clause-pieces.ts";

export const readVersionOneAdditions: ReadCatalogueAdditions = (request) => {
  const names = readRuleSetVersionOneNames(request);
  if (names.outcome === "failed") {
    return names;
  }
  const clauses = readPieceSights({ ...request, names: names.value });
  if (clauses.outcome === "failed") {
    return clauses;
  }
  const judged = { clauses: clauses.value, names: names.value };
  return {
    outcome: "ok",
    value: {
      formatsOfToday: names.value.formatsOfToday,
      namedChecks: [...names.value.clauseOfCheck.keys()],
      reviewOnlyChecks: listReviewOnlyChecks(judged),
      findFormRepeats: () => findRepeatedClauseForms(judged),
      findFaults: (held) => findClauseFaults({ ...judged, ...held }),
    },
  };
};
