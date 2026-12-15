import type { Finding } from "../finding/governance.ts";
import type { ClauseAddress, RuleSetIdentity } from "../rule-set/clause-address-types.ts";
import { sameClauseAddress } from "../rule-set/clause-address.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import { type OwnedName, ownedNameText } from "../rule-set/rule-set-identity.ts";
import type { Remedy } from "../runner/runner-result-types.ts";
import type { RecordKindName, Specific, Standing } from "./authored-item-types.ts";

export type TodaysRecordFormat = "authorised-location" | "file-carve-out" | "none-yet";

export type Principle = {
  readonly ruleSet: RuleSetIdentity;
  readonly name: string;
  readonly sourceFile?: string;
  readonly title: string;
};

export type Rule = {
  readonly ruleSet: RuleSetIdentity;
  readonly name: string;
  readonly sourceFile?: string;
  readonly title: string;
  readonly principle: Principle;
  readonly standing: Standing;
};

export type RecipeReason = { readonly text: string; readonly standing: Standing };

export type SymptomAddress = OwnedName;

export type CheckAddress = { readonly name: string; readonly symptom: SymptomAddress };

export type AnsweredForm = { readonly check: CheckAddress; readonly form: string };

export type RecipeExample = {
  readonly anchor: string;
  readonly answers: readonly AnsweredForm[];
};

export type Recipe = {
  readonly ruleSet: RuleSetIdentity;
  readonly name: string;
  readonly sourceFile?: string;
  readonly title: string;
  readonly standing: Standing;
  readonly reason: RecipeReason;
  readonly examples?: readonly RecipeExample[];
};

export type RecordKind = {
  readonly name: RecordKindName;
  readonly title: string;
  readonly phrase: string;
  readonly todaysFormat: TodaysRecordFormat;
};

export type AuthorisedLocationKind = RecordKind & { readonly name: "authorised-location" };

export type UnboundRecordKind = RecordKind & {
  readonly name: Exclude<RecordKindName, "authorised-location">;
};

export type Pointed =
  | { readonly kind: "rule"; readonly rule: Rule }
  | { readonly kind: "principle"; readonly principle: Principle };

export type PointAddress = OwnedName & { readonly kind: Pointed["kind"] };

export type Case = {
  readonly ruleSet: RuleSetIdentity;
  readonly name: string;
  readonly sourceFile?: string;
  readonly title: string;
  readonly standing: Standing;
  readonly owes: readonly Pointed[];
};

export type Indication = {
  readonly case: Case;
  readonly situation?: string;
  readonly points: readonly Pointed[];
};

export type AuthorisedCorrectUse = {
  readonly situation: string;
  readonly kind: AuthorisedLocationKind;
  readonly at?: string;
  readonly binds: readonly Specific[];
};

export type UnboundCorrectUse = {
  readonly situation: string;
  readonly kind: UnboundRecordKind;
  readonly at?: string;
};

export type CorrectUse = AuthorisedCorrectUse | UnboundCorrectUse;

export type Authorisation =
  | { readonly authorised: "binds"; readonly specifics: readonly Specific[] }
  | { readonly authorised: "no-correct-use" };

export type Symptom = {
  readonly ruleSet: RuleSetIdentity;
  readonly name: string;
  readonly sourceFile?: string;
  readonly title: string;
  readonly seen: string;
  readonly mayIndicate: readonly Indication[];
  readonly breachUsuallySits: string;
  readonly recipes: readonly Recipe[];
  readonly correctUses: readonly CorrectUse[];
};

export type FormSight = { readonly form: string; readonly symptom: SymptomAddress };

export type ClauseSight =
  | { readonly kind: "one-symptom"; readonly symptom: SymptomAddress }
  | { readonly kind: "symptom-by-form"; readonly forms: readonly FormSight[] }
  | {
      readonly kind: "method";
      readonly recipe: Recipe;
      readonly outcomeSeenBy: readonly SymptomAddress[];
    }
  | { readonly kind: "outside-the-cases" };

export type CataloguedClause = { readonly clause: ClauseAddress; readonly sight: ClauseSight };

export type Engine = { readonly name: EngineId };

export type CheckContent = CheckAddress & {
  readonly page: string;
  readonly clause?: ClauseAddress;
  readonly forms: readonly string[];
  readonly findingSpecifics: readonly Specific[];
};

export type Check = CheckContent & { readonly engines: readonly Engine[] };

export type NamedBan = { readonly outsideDependency: string };

type CatalogueBody = {
  readonly principles: readonly Principle[];
  readonly rules: readonly Rule[];
  readonly cases: readonly Case[];
  readonly recipes: readonly Recipe[];
  readonly recordKinds: readonly RecordKind[];
  readonly symptoms: readonly Symptom[];
  readonly clauses: readonly CataloguedClause[];
  readonly namedBans: readonly NamedBan[];
};

export type CatalogueContent = CatalogueBody & { readonly checks: readonly CheckContent[] };

export type SymptomCatalogue = CatalogueBody & { readonly checks: readonly Check[] };

export type CatalogueHolding =
  | { readonly held: "catalogue"; readonly catalogue: SymptomCatalogue }
  | { readonly held: "none" };

export type ContentHolding =
  | { readonly held: "catalogue"; readonly content: CatalogueContent }
  | { readonly held: "none" };

export type SymptomReading =
  | { readonly reading: "named"; readonly symptom: SymptomAddress }
  | { readonly reading: "sees-no-symptom" }
  | { readonly reading: "not-in-catalogue" };

export const mapPointToOwnedName = (request: { readonly point: Pointed }): OwnedName =>
  request.point.kind === "rule" ? request.point.rule : request.point.principle;

export const mapPointToAddress = (request: { readonly point: Pointed }): PointAddress => {
  const { ruleSet, name } = mapPointToOwnedName(request);
  return { kind: request.point.kind, ruleSet, name };
};

export const mapOwesToPointAddress = (request: {
  readonly points: readonly Pointed[];
  readonly owes: string;
}): PointAddress | undefined => {
  const point = request.points.find(
    (candidate) => mapPointToOwnedName({ point: candidate }).name === request.owes,
  );
  return point === undefined ? undefined : mapPointToAddress({ point });
};

export const mapPointToName = (request: { readonly point: Pointed }): string =>
  mapPointToOwnedName(request).name;

export const mapPointsToNames = (request: {
  readonly points: readonly Pointed[];
}): readonly string[] => [
  ...new Set(request.points.map((point) => ownedNameText(mapPointToOwnedName({ point })))),
];

export const mapContentToCatalogue = (request: {
  readonly holding: ContentHolding;
  readonly checks: readonly Check[];
}): CatalogueHolding =>
  request.holding.held === "none"
    ? request.holding
    : { held: "catalogue", catalogue: { ...request.holding.content, checks: request.checks } };

export const NOT_IN_CATALOGUE: SymptomReading = { reading: "not-in-catalogue" };

const formReadingOf = (request: {
  readonly forms: readonly FormSight[];
  readonly remedy: Remedy | undefined;
}): SymptomReading => {
  const form = request.forms.find((candidate) => candidate.form === request.remedy?.form);
  return form === undefined ? NOT_IN_CATALOGUE : { reading: "named", symptom: form.symptom };
};

const sightReadingOf = (request: {
  readonly sight: ClauseSight;
  readonly remedy: Remedy | undefined;
}): SymptomReading => {
  switch (request.sight.kind) {
    case "one-symptom":
      return { reading: "named", symptom: request.sight.symptom };
    case "symptom-by-form":
      return formReadingOf({ forms: request.sight.forms, remedy: request.remedy });
    case "method":
    case "outside-the-cases":
      return { reading: "sees-no-symptom" };
  }
};

export type ClauseAndRemedy = Pick<Finding, "clause" | "remedy">;

export const symptomReadingOf = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly finding: ClauseAndRemedy;
}): SymptomReading => {
  const catalogued = request.catalogue.clauses.find(
    (entry) => sameClauseAddress({ left: entry.clause, right: request.finding.clause }) === "same",
  );
  return catalogued === undefined
    ? NOT_IN_CATALOGUE
    : sightReadingOf({ sight: catalogued.sight, remedy: request.finding.remedy });
};

export const mapSymptomToAuthorisation = (request: {
  readonly symptom: Pick<Symptom, "correctUses">;
}): Authorisation => {
  const [authorised] = request.symptom.correctUses.flatMap((use) => ("binds" in use ? [use] : []));
  return authorised === undefined
    ? { authorised: "no-correct-use" }
    : { authorised: "binds", specifics: authorised.binds };
};

export const mapSymptomToAddress = (request: { readonly symptom: Symptom }): SymptomAddress => ({
  ruleSet: request.symptom.ruleSet,
  name: request.symptom.name,
});

export const mapCheckToAddress = (request: { readonly check: CheckAddress }): CheckAddress => ({
  name: request.check.name,
  symptom: { ruleSet: request.check.symptom.ruleSet, name: request.check.symptom.name },
});
