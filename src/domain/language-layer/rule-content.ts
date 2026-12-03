import type { Result } from "../result.ts";
import type { RuleSetIdentity } from "../rule-set/clause-address-types.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import { type OwnedName, ownedNameText } from "../rule-set/rule-set-identity.ts";
import type { CheckAddressText } from "./check-address-text.ts";
import { qualifiedAddressOf, qualifiedCheckAddressOf } from "./check-address.ts";
import type {
  Case,
  CatalogueContent,
  Check,
  CheckAddress,
  CheckContent,
  NamedBan,
  Recipe,
  Symptom,
  SymptomAddress,
} from "./symptom-catalogue.ts";

export type SymptomUnheld = { readonly kind: "symptom-unheld"; readonly symptom: SymptomAddress };

export type CheckUnheld = { readonly kind: "check-unheld"; readonly check: CheckAddress };

export type RecipeUnheld = { readonly kind: "recipe-unheld"; readonly recipe: OwnedName };

export type CaseUnheld = { readonly kind: "case-unheld"; readonly case: OwnedName };

export type NamedBanAddress = {
  readonly ruleSet: RuleSetIdentity;
  readonly outsideDependency: string;
};

export type NamedBanUnheld = {
  readonly kind: "named-ban-unheld";
  readonly namedBan: NamedBanAddress;
};

export type RuleContent<Field extends keyof Symptom = keyof Symptom> = {
  readonly symptoms: ReadonlyMap<string, Pick<Symptom, Field>>;
  readonly check: (address: CheckAddress) => Result<CheckContent, CheckUnheld>;
  readonly recipe: (address: OwnedName) => Result<Recipe, RecipeUnheld>;
  readonly case: (address: OwnedName) => Result<Case, CaseUnheld>;
  readonly namedBan: (address: NamedBanAddress) => Result<NamedBan, NamedBanUnheld>;
};

export type RuleSetContent = {
  readonly ruleSet: RuleSetIdentity;
  readonly catalogue: Pick<
    CatalogueContent,
    "symptoms" | "checks" | "recipes" | "cases" | "namedBans"
  >;
};

export type ObservedCheck = {
  readonly ruleSet: RuleSetIdentity;
  readonly check: CheckAddressText;
  readonly engine: EngineId;
};

export type ObservedCheckMiss = {
  readonly kind: "check-unheld" | "engine-unbound";
  readonly observed: ObservedCheck;
};

export type CheckEngines = {
  readonly checkOnEngine: (observed: ObservedCheck) => Result<Check, ObservedCheckMiss>;
};

const createIndex = <Content>(request: {
  readonly contents: readonly Content[];
  readonly address: (content: Content) => string;
}): ReadonlyMap<string, Content> =>
  new Map(
    request.contents.map((content): readonly [string, Content] => [
      request.address(content),
      content,
    ]),
  );

const mapIndexToAccessor =
  <Address, Content, Miss>(request: {
    readonly index: ReadonlyMap<string, Content>;
    readonly address: (address: Address) => string;
    readonly miss: (address: Address) => Miss;
  }) =>
  (address: Address): Result<Content, Miss> => {
    const content = request.index.get(request.address(address));
    return content === undefined
      ? { outcome: "failed", error: request.miss(address) }
      : { outcome: "ok", value: content };
  };

const mapNamedBanToKey = (address: NamedBanAddress): string =>
  ownedNameText({ ruleSet: address.ruleSet, name: address.outsideDependency.toLowerCase() });

const mapCataloguesToOwnedContents = <Content>(request: {
  readonly catalogues: readonly RuleSetContent[];
  readonly contents: (catalogue: RuleSetContent["catalogue"]) => readonly Content[];
}): readonly { readonly ruleSet: RuleSetIdentity; readonly content: Content }[] =>
  request.catalogues.flatMap(({ ruleSet, catalogue }) =>
    request.contents(catalogue).map((content) => ({ ruleSet, content })),
  );

export const createRuleContent = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): RuleContent => {
  const { catalogues } = request;
  return {
    symptoms: createIndex({
      contents: request.catalogues.flatMap(({ catalogue }) => catalogue.symptoms),
      address: ownedNameText,
    }),
    check: mapIndexToAccessor({
      index: createIndex({
        contents: request.catalogues.flatMap(({ catalogue }) => catalogue.checks),
        address: (check) => qualifiedCheckAddressOf({ check }),
      }),
      address: (check: CheckAddress) => qualifiedCheckAddressOf({ check }),
      miss: (check): CheckUnheld => ({ kind: "check-unheld", check }),
    }),
    recipe: mapIndexToAccessor({
      index: createIndex({
        contents: request.catalogues.flatMap(({ catalogue }) => catalogue.recipes),
        address: ownedNameText,
      }),
      address: (recipe: OwnedName) => ownedNameText(recipe),
      miss: (recipe): RecipeUnheld => ({ kind: "recipe-unheld", recipe }),
    }),
    case: mapIndexToAccessor({
      index: new Map(
        mapCataloguesToOwnedContents({ catalogues, contents: ({ cases }) => cases }).map(
          ({ ruleSet, content }): readonly [string, Case] => [
            ownedNameText({ ruleSet, name: content.name }),
            content,
          ],
        ),
      ),
      address: (owning: OwnedName) => ownedNameText(owning),
      miss: (owning): CaseUnheld => ({ kind: "case-unheld", case: owning }),
    }),
    namedBan: mapIndexToAccessor({
      index: new Map(
        mapCataloguesToOwnedContents({ catalogues, contents: ({ namedBans }) => namedBans }).map(
          ({ ruleSet, content }): readonly [string, NamedBan] => [
            mapNamedBanToKey({ ruleSet, outsideDependency: content.outsideDependency }),
            content,
          ],
        ),
      ),
      address: mapNamedBanToKey,
      miss: (namedBan): NamedBanUnheld => ({ kind: "named-ban-unheld", namedBan }),
    }),
  };
};

export const createCheckEngines = (request: {
  readonly catalogues: readonly { readonly checks: readonly Check[] }[];
}): CheckEngines => {
  const index = createIndex({
    contents: request.catalogues.flatMap(({ checks }) => checks),
    address: (check) => qualifiedCheckAddressOf({ check }),
  });
  return {
    checkOnEngine: (observed) => {
      const check = index.get(
        qualifiedAddressOf({ ruleSet: observed.ruleSet, address: observed.check }),
      );
      if (check === undefined) {
        return { outcome: "failed", error: { kind: "check-unheld", observed } };
      }
      return check.engines.some(({ name }) => name === observed.engine)
        ? { outcome: "ok", value: check }
        : { outcome: "failed", error: { kind: "engine-unbound", observed } };
    },
  };
};

export const mapAddressToSymptom = <Field extends keyof Symptom>(request: {
  readonly content: Pick<RuleContent<Field>, "symptoms">;
  readonly symptom: SymptomAddress;
}): Result<Pick<Symptom, Field>, SymptomUnheld> => {
  const symptom = request.content.symptoms.get(ownedNameText(request.symptom));
  return symptom === undefined
    ? { outcome: "failed", error: { kind: "symptom-unheld", symptom: request.symptom } }
    : { outcome: "ok", value: symptom };
};
