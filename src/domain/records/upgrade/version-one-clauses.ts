import type { Finding } from "../../finding/governance.ts";
import type { CheckAddress, SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { compareClauseAddresses } from "../../rule-set/clause-address.ts";
import type { Remedy } from "../../runner/runner-result-types.ts";
import type { RuleSetCatalogue } from "../../settings/check-choices.ts";

export type VersionOneFormSight = { readonly form: string; readonly symptom: SymptomAddress };

export type VersionOneSight =
  | { readonly kind: "one-symptom"; readonly symptom: SymptomAddress }
  | { readonly kind: "symptom-by-form"; readonly forms: readonly VersionOneFormSight[] }
  | { readonly kind: "sees-no-symptom" };

export type VersionOneClause = {
  readonly clause: ClauseAddress;
  readonly sight: VersionOneSight;
  readonly checks: readonly CheckAddress[];
};

export type UpgradeCatalogue = RuleSetCatalogue & {
  readonly versionOneClauses: readonly VersionOneClause[];
};

export type SymptomReading =
  | { readonly reading: "named"; readonly symptom: SymptomAddress }
  | { readonly reading: "sees-no-symptom" }
  | { readonly reading: "not-in-catalogue" };

export type ClauseAndRemedy = Pick<Finding, "clause" | "remedy">;

const NOT_IN_CATALOGUE: SymptomReading = { reading: "not-in-catalogue" };

const mapFormsToSymptomReading = (request: {
  readonly forms: readonly VersionOneFormSight[];
  readonly remedy: Remedy | undefined;
}): SymptomReading => {
  const form = request.forms.find((candidate) => candidate.form === request.remedy?.form);
  return form === undefined ? NOT_IN_CATALOGUE : { reading: "named", symptom: form.symptom };
};

const mapSightToSymptomReading = (request: {
  readonly sight: VersionOneSight;
  readonly remedy: Remedy | undefined;
}): SymptomReading => {
  switch (request.sight.kind) {
    case "one-symptom":
      return { reading: "named", symptom: request.sight.symptom };
    case "symptom-by-form":
      return mapFormsToSymptomReading({ forms: request.sight.forms, remedy: request.remedy });
    case "sees-no-symptom":
      return { reading: "sees-no-symptom" };
  }
};

export const mapFindingToSymptomReading = (request: {
  readonly clauses: readonly VersionOneClause[];
  readonly finding: ClauseAndRemedy;
}): SymptomReading => {
  const listed = request.clauses.find(
    (entry) =>
      compareClauseAddresses({ left: entry.clause, right: request.finding.clause }) === "same",
  );
  return listed === undefined
    ? NOT_IN_CATALOGUE
    : mapSightToSymptomReading({ sight: listed.sight, remedy: request.finding.remedy });
};
