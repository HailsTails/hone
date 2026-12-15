import { gatheredOutcomes } from "../gathered-outcomes.ts";
import type { Result } from "../result.ts";
import type { RuleSetIdentity } from "../rule-set/clause-address-types.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import { type OwnedName, ownedNameText } from "../rule-set/rule-set-identity.ts";
import type { CheckAddressText } from "./check-address-text.ts";
import { checkAddressOf, qualifiedAddressOf, qualifiedCheckAddressOf } from "./check-address.ts";
import type {
  AnsweredForm,
  Case,
  CatalogueContent,
  Check,
  CheckAddress,
  CheckContent,
  NamedBan,
  Pointed,
  Recipe,
  Symptom,
  SymptomAddress,
} from "./symptom-catalogue.ts";

export type SymptomUnheld = { readonly kind: "symptom-unheld"; readonly symptom: SymptomAddress };

export type CheckUnheld = { readonly kind: "check-unheld"; readonly check: CheckAddress };

export type RecipeUnheld = { readonly kind: "recipe-unheld"; readonly recipe: OwnedName };

export type CaseUnheld = { readonly kind: "case-unheld"; readonly case: OwnedName };

export type CaseNameUnheld = { readonly kind: "case-name-unheld"; readonly case: string };

export type NamedBanAddress = {
  readonly ruleSet: RuleSetIdentity;
  readonly outsideDependency: string;
};

export type NamedBanUnheld = {
  readonly kind: "named-ban-unheld";
  readonly namedBan: NamedBanAddress;
};

export type ExampleAddress = { readonly recipe: OwnedName; readonly anchor: string };

export type RuleContent<Field extends keyof Symptom = keyof Symptom> = {
  readonly symptom: (address: SymptomAddress) => Result<Pick<Symptom, Field>, SymptomUnheld>;
  readonly check: (address: CheckAddress) => Result<CheckContent, CheckUnheld>;
  readonly recipe: (address: OwnedName) => Result<Recipe, RecipeUnheld>;
  readonly case: (address: OwnedName) => Result<Case, CaseUnheld>;
  readonly caseNamed: (name: string) => Result<Case, CaseNameUnheld>;
  readonly namedBan: (address: NamedBanAddress) => Result<NamedBan, NamedBanUnheld>;
  readonly pointsOfSymptom: (symptom: SymptomAddress) => Result<readonly Pointed[], SymptomUnheld>;
  readonly checksOfSymptom: (symptom: SymptomAddress) => readonly CheckContent[];
  readonly examplesOfForm: (answered: AnsweredForm) => readonly ExampleAddress[];
};

export type RuleSetContent = {
  readonly ruleSet: RuleSetIdentity;
  readonly catalogue: Pick<
    CatalogueContent,
    "symptoms" | "checks" | "recipes" | "cases" | "namedBans"
  >;
};

export type QualifiedCheckAddress = {
  readonly ruleSet: RuleSetIdentity;
  readonly check: CheckAddressText;
};

export type QualifiedCheckUnheld = {
  readonly kind: "check-unheld";
  readonly address: QualifiedCheckAddress;
};

export type ObservedCheck = QualifiedCheckAddress & { readonly mechanism: EngineId };

export type ObservedCheckMiss = {
  readonly kind: "check-unheld" | "engine-unbound";
  readonly observed: ObservedCheck;
};

export type CheckEngines<Held extends Check = Check> = {
  readonly checks: readonly Held[];
  readonly checkWithEngines: (address: QualifiedCheckAddress) => Result<Held, QualifiedCheckUnheld>;
  readonly checkOnEngine: (observed: ObservedCheck) => Result<Held, ObservedCheckMiss>;
};

export type HeldCheck<Field extends keyof Symptom = keyof Symptom> = Check & {
  readonly heldSymptom: Pick<Symptom, Field>;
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

export const mapSymptomToPoints = (request: {
  readonly symptom: Pick<Symptom, "mayIndicate">;
}): readonly Pointed[] => request.symptom.mayIndicate.flatMap(({ points }) => points);

const createPointsIndex = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): ReadonlyMap<string, readonly Pointed[]> =>
  new Map(
    request.catalogues
      .flatMap(({ catalogue }) => catalogue.symptoms)
      .map((symptom): readonly [string, readonly Pointed[]] => [
        ownedNameText(symptom),
        mapSymptomToPoints({ symptom }),
      ]),
  );

const createChecksIndex = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): ReadonlyMap<string, readonly CheckContent[]> =>
  Map.groupBy(
    request.catalogues.flatMap(({ catalogue }) => catalogue.checks),
    (check) => ownedNameText(check.symptom),
  );

type FormExample = {
  readonly check: string;
  readonly form: string;
  readonly example: ExampleAddress;
};

const mapRecipeToFormExamples = (recipe: Recipe): readonly FormExample[] =>
  (recipe.examples ?? []).flatMap(({ anchor, answers }) => {
    const example: ExampleAddress = {
      recipe: { ruleSet: recipe.ruleSet, name: recipe.name },
      anchor,
    };
    return answers.map(({ check, form }) => ({
      check: qualifiedCheckAddressOf({ check }),
      form,
      example,
    }));
  });

const createExamplesIndex = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): ReadonlyMap<string, ReadonlyMap<string, readonly ExampleAddress[]>> =>
  new Map(
    [
      ...Map.groupBy(
        request.catalogues.flatMap(({ catalogue }) =>
          catalogue.recipes.flatMap(mapRecipeToFormExamples),
        ),
        ({ check }) => check,
      ),
    ].map(
      ([check, examples]): readonly [string, ReadonlyMap<string, readonly ExampleAddress[]>] => [
        check,
        new Map(
          [...Map.groupBy(examples, ({ form }) => form)].map(
            ([form, formExamples]): readonly [string, readonly ExampleAddress[]] => [
              form,
              [...new Set(formExamples.map(({ example }) => example))],
            ],
          ),
        ),
      ],
    ),
  );

const createFirstNamedIndex = <Content extends { readonly name: string }>(request: {
  readonly contents: readonly Content[];
}): ReadonlyMap<string, Content> =>
  new Map(
    request.contents
      .toReversed()
      .map((content): readonly [string, Content] => [content.name, content]),
  );

const createOwnedNameAccessor = <Content extends OwnedName, Miss>(request: {
  readonly contents: readonly Content[];
  readonly miss: (address: OwnedName) => Miss;
}): ((address: OwnedName) => Result<Content, Miss>) =>
  mapIndexToAccessor({
    index: createIndex({ contents: request.contents, address: ownedNameText }),
    address: (owned: OwnedName) => ownedNameText(owned),
    miss: request.miss,
  });

const createSymptomUnheld = (symptom: SymptomAddress): SymptomUnheld => ({
  kind: "symptom-unheld",
  symptom,
});

export const createRuleContent = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): RuleContent => {
  const { catalogues } = request;
  const checksOfSymptom = createChecksIndex({ catalogues });
  const examples = createExamplesIndex({ catalogues });
  return {
    pointsOfSymptom: mapIndexToAccessor({
      index: createPointsIndex({ catalogues }),
      address: (symptom: SymptomAddress) => ownedNameText(symptom),
      miss: createSymptomUnheld,
    }),
    checksOfSymptom: (symptom) => checksOfSymptom.get(ownedNameText(symptom)) ?? [],
    examplesOfForm: ({ check, form }) =>
      examples.get(qualifiedCheckAddressOf({ check }))?.get(form) ?? [],
    symptom: createOwnedNameAccessor({
      contents: catalogues.flatMap(({ catalogue }) => catalogue.symptoms),
      miss: createSymptomUnheld,
    }),
    check: mapIndexToAccessor({
      index: createIndex({
        contents: catalogues.flatMap(({ catalogue }) => catalogue.checks),
        address: (check) => qualifiedCheckAddressOf({ check }),
      }),
      address: (check: CheckAddress) => qualifiedCheckAddressOf({ check }),
      miss: (check): CheckUnheld => ({ kind: "check-unheld", check }),
    }),
    recipe: createOwnedNameAccessor({
      contents: catalogues.flatMap(({ catalogue }) => catalogue.recipes),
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
    caseNamed: mapIndexToAccessor({
      index: createFirstNamedIndex({
        contents: catalogues.flatMap(({ catalogue }) => catalogue.cases),
      }),
      address: (name: string) => name,
      miss: (name): CaseNameUnheld => ({ kind: "case-name-unheld", case: name }),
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

export type EngineBinding = "bound" | "unbound";

export const mapCheckToEngineBinding = (request: {
  readonly check: { readonly engines: readonly { readonly name: EngineId }[] };
  readonly engine: EngineId;
}): EngineBinding =>
  request.check.engines.some(({ name }) => name === request.engine) ? "bound" : "unbound";

export const createCheckEngines = <Held extends Check>(request: {
  readonly catalogues: readonly { readonly checks: readonly Held[] }[];
}): CheckEngines<Held> => {
  const checks = request.catalogues.flatMap((catalogue) => catalogue.checks);
  const index = createIndex({
    contents: checks,
    address: (check) => qualifiedCheckAddressOf({ check }),
  });
  const checkWithEngines = (address: QualifiedCheckAddress): Result<Held, QualifiedCheckUnheld> => {
    const check = index.get(
      qualifiedAddressOf({ ruleSet: address.ruleSet, address: address.check }),
    );
    return check === undefined
      ? { outcome: "failed", error: { kind: "check-unheld", address } }
      : { outcome: "ok", value: check };
  };
  return {
    checks,
    checkWithEngines,
    checkOnEngine: ({ ruleSet, check: address, mechanism }) => {
      const observed = { ruleSet, check: address, mechanism };
      const check = checkWithEngines(observed);
      if (check.outcome === "failed") {
        return { outcome: "failed", error: { kind: "check-unheld", observed } };
      }
      return mapCheckToEngineBinding({ check: check.value, engine: mechanism }) === "bound"
        ? check
        : { outcome: "failed", error: { kind: "engine-unbound", observed } };
    },
  };
};

export const mapChecksToHeldChecks = (request: {
  readonly content: Pick<RuleContent, "symptom">;
  readonly checks: readonly Check[];
}): Result<readonly HeldCheck[], SymptomUnheld> =>
  gatheredOutcomes({
    outcomes: request.checks.map((check): Result<readonly HeldCheck[], SymptomUnheld> => {
      const symptom = request.content.symptom(check.symptom);
      return symptom.outcome === "failed"
        ? symptom
        : { outcome: "ok", value: [{ ...check, heldSymptom: symptom.value }] };
    }),
  });

export const createHeldChecks = (request: {
  readonly catalogues: readonly (RuleSetContent & {
    readonly catalogue: { readonly checks: readonly Check[] };
  })[];
}): Result<readonly HeldCheck[], SymptomUnheld> =>
  mapChecksToHeldChecks({
    content: createRuleContent(request),
    checks: request.catalogues.flatMap(({ catalogue }) => catalogue.checks),
  });

export const listCheckAddresses = (request: {
  readonly catalogues: readonly Pick<RuleSetContent, "catalogue">[];
}): readonly CheckAddressText[] =>
  request.catalogues.flatMap(({ catalogue }) =>
    catalogue.checks.map((check) => checkAddressOf({ check })),
  );
