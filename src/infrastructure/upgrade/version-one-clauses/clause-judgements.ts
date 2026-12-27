import type { HeldNames } from "../../../application/ports/catalogue-additions.ts";
import {
  type CatalogueFault,
  listRepeats,
} from "../../../domain/language-layer/catalogue-fault.ts";
import {
  type CheckAddressText,
  type CheckNames,
  mapCheckNamesToAddressText,
  mapCheckToAddressText,
  mapTextToCheckNames,
} from "../../../domain/language-layer/check-address-text.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import {
  clauseAddressText,
  compareClauseAddresses,
  findRepeatedClauses,
} from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { SightedClause, SightWire } from "../version-one-names/clause-sight-wire.ts";
import type { VersionOneNames } from "../version-one-names/version-one-names.ts";

type JudgedClauses = {
  readonly clauses: readonly SightedClause[];
  readonly names: Pick<VersionOneNames, "clauseOfCheck">;
};

type ClauseCheck = { readonly check: CheckNames; readonly clause: ClauseAddress };

const listClauseChecks = (request: Pick<JudgedClauses, "names">): readonly ClauseCheck[] =>
  [...request.names.clauseOfCheck].flatMap(([text, clause]) => {
    const check = mapTextToCheckNames({ text });
    return check === undefined ? [] : [{ check, clause }];
  });

const listChecksOfClause = (request: {
  readonly clause: ClauseAddress;
  readonly checks: readonly ClauseCheck[];
}): readonly ClauseCheck[] =>
  request.checks.filter(
    ({ clause }) => compareClauseAddresses({ left: clause, right: request.clause }) === "same",
  );

const mapSightToSeenNames = (request: { readonly sight: SightWire }): readonly string[] => {
  const { sight } = request;
  switch (sight.kind) {
    case "one-symptom":
      return [sight.symptom];
    case "symptom-by-form":
      return sight.forms.map(({ symptom }) => symptom);
    case "method":
      return sight.outcomeSeenBy;
    case "outside-the-cases":
      return [];
  }
};

const mapSightToCheckableNames = (request: { readonly sight: SightWire }): readonly string[] =>
  request.sight.kind === "method" ? [] : [...new Set(mapSightToSeenNames(request))];

export const findRepeatedClauseForms = (
  request: Pick<JudgedClauses, "clauses">,
): readonly CatalogueFault[] =>
  request.clauses.flatMap(({ clause, sight }) =>
    sight.kind === "symptom-by-form"
      ? listRepeats({ entries: sight.forms, mapEntryToKey: ({ form }) => form }).map(
          ({ form }): CatalogueFault => ({ kind: "form-listed-twice", clause, form }),
        )
      : [],
  );

const findRepeats = (
  request: Pick<JudgedClauses, "clauses"> & { readonly checks: readonly ClauseCheck[] },
): readonly CatalogueFault[] => [
  ...findRepeatedClauses({ clauses: request.clauses.map(({ clause }) => clause) }).map(
    (clause): CatalogueFault => ({ kind: "clause-listed-twice", clause }),
  ),
  ...listRepeats({
    entries: request.checks,
    mapEntryToKey: ({ check, clause }) =>
      `${check.symptom} ${clauseAddressText({ address: clause })}`,
  }).map(({ check, clause }): CatalogueFault => ({
    kind: "clause-checked-twice",
    symptom: check.symptom,
    clause,
  })),
  ...findRepeatedClauseForms(request),
];

const findUnheldNames = (
  request: HeldNames & Pick<JudgedClauses, "clauses">,
): readonly CatalogueFault[] => {
  const symptoms = new Set(request.symptoms.map(({ name }) => name));
  const recipes = new Set(request.recipes.map(({ name }) => name));
  return request.clauses.flatMap(({ sight }) =>
    [
      ...(sight.kind === "method" && !recipes.has(sight.recipe) ? [sight.recipe] : []),
      ...mapSightToSeenNames({ sight }).filter((name) => !symptoms.has(name)),
    ].map((name): CatalogueFault => ({ kind: "name-unheld", listing: "clauses", name })),
  );
};

const findChecksOutOfSight = (
  request: Pick<JudgedClauses, "clauses"> & { readonly checks: readonly ClauseCheck[] },
): readonly CatalogueFault[] =>
  request.checks.flatMap(({ check, clause }): readonly CatalogueFault[] => {
    const sighted = request.clauses.find(
      (candidate) => compareClauseAddresses({ left: candidate.clause, right: clause }) === "same",
    );
    if (sighted === undefined) {
      return [{ kind: "clause-unheld", clause }];
    }
    return mapSightToCheckableNames(sighted).includes(check.symptom)
      ? []
      : [
          {
            kind: "check-out-of-sight",
            check: mapCheckNamesToAddressText(check),
            clause: sighted.clause,
            symptom: check.symptom,
          },
        ];
  });

const findUncheckedSightings = (
  request: Pick<JudgedClauses, "clauses"> & { readonly checks: readonly ClauseCheck[] },
): readonly CatalogueFault[] =>
  request.clauses.flatMap(({ clause, sight }) => {
    const checked = listChecksOfClause({ clause, checks: request.checks });
    return checked.length === 0
      ? []
      : mapSightToCheckableNames({ sight })
          .filter((name) => !checked.some(({ check }) => check.symptom === name))
          .map((symptom): CatalogueFault => ({ kind: "sighting-unchecked", clause, symptom }));
  });

export const findClauseFaults = (request: JudgedClauses & HeldNames): readonly CatalogueFault[] => {
  const judged = { ...request, checks: listClauseChecks(request) };
  return (
    [
      findRepeats(judged),
      findUnheldNames(judged),
      findChecksOutOfSight(judged),
      findUncheckedSightings(judged),
    ].find((faults) => faults.length > 0) ?? []
  );
};

export const listReviewOnlyChecks = (request: JudgedClauses): readonly CheckAddressText[] => {
  const checks = listClauseChecks(request);
  return request.clauses.flatMap(({ clause, sight }) =>
    listChecksOfClause({ clause, checks }).length === 0
      ? mapSightToSeenNames({ sight }).map((symptom) =>
          mapCheckToAddressText({ check: { name: clause.clause, symptom: { name: symptom } } }),
        )
      : [],
  );
};
