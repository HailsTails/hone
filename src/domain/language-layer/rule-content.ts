import { gatheredOutcomes } from "../gathered-outcomes.ts";
import type { Result } from "../result.ts";
import type { ClauseAddress, RuleSetIdentity } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import { type OwnedName, ownedNameText } from "../rule-set/rule-set-identity.ts";
import type { CheckAddressText } from "./check-address-text.ts";
import { checkAddressOf, qualifiedAddressOf, qualifiedCheckAddressOf } from "./check-address.ts";
import { createClauseChecks, mapClauseToChecks } from "./clause-checks.ts";
import type {
  AnsweredForm,
  Case,
  CatalogueContent,
  Check,
  CheckAddress,
  CheckContent,
  Engine,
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

export type RuleContent<
  Field extends keyof Symptom = keyof Symptom,
  Each extends CheckContent = CheckContent,
> = {
  readonly symptom: (address: SymptomAddress) => Result<Pick<Symptom, Field>, SymptomUnheld>;
  readonly check: (address: CheckAddress) => Result<Each, CheckUnheld>;
  readonly recipe: (address: OwnedName) => Result<Recipe, RecipeUnheld>;
  readonly case: (address: OwnedName) => Result<Case, CaseUnheld>;
  readonly caseNamed: (name: string) => Result<Case, CaseNameUnheld>;
  readonly namedBan: (address: NamedBanAddress) => Result<NamedBan, NamedBanUnheld>;
  readonly pointsOfSymptom: (symptom: SymptomAddress) => Result<readonly Pointed[], SymptomUnheld>;
  readonly checksOfSymptom: (symptom: SymptomAddress) => readonly CheckContent[];
  readonly checksOfClause: (clause: ClauseAddress) => readonly Each[];
  readonly examplesOfForm: (answered: AnsweredForm) => readonly ExampleAddress[];
  readonly catalogue: RuleSetContent<Each>["catalogue"];
};

export type RuleSetContent<Each extends CheckContent = CheckContent> = {
  readonly ruleSet: RuleSetIdentity;
  readonly catalogue: Omit<CatalogueContent, "checks"> & { readonly checks: readonly Each[] };
};

const createRunCatalogue = <Each extends CheckContent>(request: {
  readonly catalogues: readonly RuleSetContent<Each>[];
}): RuleSetContent<Each>["catalogue"] => {
  const tool = request.catalogues.find(({ ruleSet }) => ruleSet === TOOL_RULE_SET)?.catalogue;
  const all = [
    ...(tool === undefined ? [] : [tool]),
    ...request.catalogues
      .filter(({ ruleSet }) => ruleSet !== TOOL_RULE_SET)
      .map(({ catalogue }) => catalogue),
  ];
  return {
    principles: all.flatMap(({ principles }) => principles),
    rules: all.flatMap(({ rules }) => rules),
    cases: all.flatMap(({ cases }) => cases),
    recipes: all.flatMap(({ recipes }) => recipes),
    symptoms: all.flatMap(({ symptoms }) => symptoms),
    checks: all.flatMap(({ checks }) => checks),
    recordKinds: tool?.recordKinds ?? [],
    clauses: tool?.clauses ?? [],
    namedBans: tool?.namedBans ?? [],
  };
};

export type QualifiedCheckAddress = {
  readonly ruleSet: RuleSetIdentity;
  readonly check: CheckAddressText;
};

export type ObservedCheck = QualifiedCheckAddress & { readonly mechanism: EngineId };

export type ObservedCheckMiss = {
  readonly kind: "observed-check-unheld" | "engine-unbound";
  readonly observed: ObservedCheck;
};

export type CheckEngines<Held extends Check = Check> = {
  readonly checks: readonly Held[];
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

const createCheckAccessor = <Each extends CheckContent>(request: {
  readonly checks: readonly Each[];
}): RuleContent<keyof Symptom, Each>["check"] =>
  mapIndexToAccessor({
    index: createIndex({
      contents: request.checks,
      address: (check) => qualifiedCheckAddressOf({ check }),
    }),
    address: (check: CheckAddress) => qualifiedCheckAddressOf({ check }),
    miss: (check): CheckUnheld => ({ kind: "check-unheld", check }),
  });

const createCheckLookups = <Each extends CheckContent>(request: {
  readonly catalogues: readonly RuleSetContent<Each>[];
}): Pick<RuleContent<keyof Symptom, Each>, "check" | "checksOfSymptom" | "checksOfClause"> => {
  const { catalogues } = request;
  const checksOfSymptom = createChecksIndex({ catalogues });
  const clauseChecks = createClauseChecks({
    catalogues: catalogues.map(({ catalogue }) => catalogue),
  });
  return {
    check: createCheckAccessor({ checks: catalogues.flatMap(({ catalogue }) => catalogue.checks) }),
    checksOfSymptom: (symptom) => checksOfSymptom.get(ownedNameText(symptom)) ?? [],
    checksOfClause: (clause) => mapClauseToChecks({ clauseChecks, clause }),
  };
};

export const createRuleContent = <Each extends CheckContent>(request: {
  readonly catalogues: readonly RuleSetContent<Each>[];
}): RuleContent<keyof Symptom, Each> => {
  const { catalogues } = request;
  const examples = createExamplesIndex({ catalogues });
  return {
    catalogue: createRunCatalogue({ catalogues }),
    ...createCheckLookups({ catalogues }),
    pointsOfSymptom: mapIndexToAccessor({
      index: createPointsIndex({ catalogues }),
      address: (symptom: SymptomAddress) => ownedNameText(symptom),
      miss: createSymptomUnheld,
    }),
    examplesOfForm: ({ check, form }) =>
      examples.get(qualifiedCheckAddressOf({ check }))?.get(form) ?? [],
    symptom: createOwnedNameAccessor({
      contents: catalogues.flatMap(({ catalogue }) => catalogue.symptoms),
      miss: createSymptomUnheld,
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

type EngineQuestion = {
  readonly check: { readonly engines: readonly Engine[] };
  readonly engine: EngineId;
};

export const mapCheckToBoundEngines = (request: EngineQuestion): readonly Engine[] =>
  request.check.engines.filter(({ name }) => name === request.engine);

export const mapCheckToEngineBinding = (request: EngineQuestion): EngineBinding =>
  mapCheckToBoundEngines(request).length > 0 ? "bound" : "unbound";

export const createCheckEngines = <Held extends Check>(request: {
  readonly catalogues: readonly { readonly checks: readonly Held[] }[];
}): CheckEngines<Held> => {
  const checks = request.catalogues.flatMap((catalogue) => catalogue.checks);
  const index = createIndex({
    contents: checks,
    address: (check) => qualifiedCheckAddressOf({ check }),
  });
  return {
    checks,
    checkOnEngine: ({ ruleSet, check: address, mechanism }) => {
      const observed = { ruleSet, check: address, mechanism };
      const check = index.get(qualifiedAddressOf({ ruleSet, address }));
      if (check === undefined) {
        return { outcome: "failed", error: { kind: "observed-check-unheld", observed } };
      }
      return mapCheckToEngineBinding({ check, engine: mechanism }) === "bound"
        ? { outcome: "ok", value: check }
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

type HeldChecksRequest = {
  readonly catalogues: readonly (RuleSetContent & {
    readonly catalogue: { readonly checks: readonly Check[] };
  })[];
};

export const createHeldChecks = (
  request: HeldChecksRequest,
): Result<readonly HeldCheck[], SymptomUnheld> =>
  mapChecksToHeldChecks({
    content: createRuleContent(request),
    checks: request.catalogues.flatMap(({ catalogue }) => catalogue.checks),
  });

export const createHeldCheckContent = (
  request: HeldChecksRequest,
): Result<Pick<RuleContent<keyof Symptom, HeldCheck>, "check">, SymptomUnheld> => {
  const held = createHeldChecks(request);
  return held.outcome === "failed"
    ? held
    : { outcome: "ok", value: { check: createCheckAccessor({ checks: held.value }) } };
};

export const listCheckAddresses = (request: {
  readonly catalogues: readonly Pick<RuleSetContent, "catalogue">[];
}): readonly CheckAddressText[] =>
  request.catalogues.flatMap(({ catalogue }) =>
    catalogue.checks.map((check) => checkAddressOf({ check })),
  );
