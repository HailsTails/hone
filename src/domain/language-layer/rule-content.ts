import { gatheredOutcomes } from "../gathered-outcomes.ts";
import type { Result } from "../result.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import { createRuleSetFacts } from "../rule-set/rule-set-facts.ts";
import type { RuleSetIdentity } from "../rule-set/rule-set-identity-types.ts";
import { type OwnedName, ownedNameText } from "../rule-set/rule-set-identity.ts";
import type { CheckAddressText } from "./check-address-text.ts";
import { qualifiedAddressOf, qualifiedCheckAddressOf } from "./check-address.ts";
import {
  mapCheckToAddress,
  type AnsweredForm,
  type Case,
  type CatalogueContent,
  type Check,
  type CheckAddress,
  type CheckContent,
  type Engine,
  type NamedBan,
  mapPointToAddress,
  mapSymptomToAddress,
  type PointAddress,
  type Pointed,
  type Principle,
  type Recipe,
  type RecipeExample,
  type Rule,
  type Symptom,
  type SymptomAddress,
} from "./symptom-catalogue.ts";

export type SymptomUnheld = { readonly kind: "symptom-unheld"; readonly symptom: SymptomAddress };

export type CheckUnheld = { readonly kind: "check-unheld"; readonly check: CheckAddress };

export type CheckLeftToReview = {
  readonly kind: "check-left-to-review";
  readonly check: CheckAddress;
};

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

export type RuleUnheld = { readonly kind: "rule-unheld"; readonly rule: OwnedName };

export type PrincipleUnheld = { readonly kind: "principle-unheld"; readonly principle: OwnedName };

export type IndicatedCase = { readonly case: OwnedName; readonly points: readonly PointAddress[] };

export type SymptomLinks = {
  readonly symptom: SymptomAddress;
  readonly indications: readonly IndicatedCase[];
  readonly recipes: readonly OwnedName[];
};

export type IndicatedAddress = OwnedName & { readonly kind: "case" | PointAddress["kind"] };

export type ItemAddress =
  | { readonly kind: "check"; readonly check: CheckAddress }
  | (OwnedName & { readonly kind: "symptom" | "rule" | "case" | "principle" });

export type ChainLookups = {
  readonly rule: (address: OwnedName) => Result<Rule, RuleUnheld>;
  readonly principle: (address: OwnedName) => Result<Principle, PrincipleUnheld>;
  readonly symptomLinks: (symptom: SymptomAddress) => Result<SymptomLinks, SymptomUnheld>;
  readonly caseOwes: (address: OwnedName) => Result<readonly PointAddress[], CaseUnheld>;
  readonly indicatingSymptoms: (indicated: IndicatedAddress) => readonly SymptomAddress[];
  readonly owingCases: (point: PointAddress) => readonly OwnedName[];
  readonly principleRules: (principle: OwnedName) => readonly OwnedName[];
  readonly itemAddresses: readonly ItemAddress[];
};

export type RuleContent<
  Field extends keyof Symptom = keyof Symptom,
  Each extends CheckContent = CheckContent,
> = {
  readonly symptom: (address: SymptomAddress) => Result<Pick<Symptom, Field>, SymptomUnheld>;
  readonly check: (address: CheckAddress) => Result<Each, CheckUnheld | CheckLeftToReview>;
  readonly recipe: (address: OwnedName) => Result<Recipe, RecipeUnheld>;
  readonly case: (address: OwnedName) => Result<Case, CaseUnheld>;
  readonly caseNamed: (name: string) => Result<Case, CaseNameUnheld>;
  readonly namedBan: (address: NamedBanAddress) => Result<NamedBan, NamedBanUnheld>;
  readonly pointsOfSymptom: (symptom: SymptomAddress) => Result<readonly Pointed[], SymptomUnheld>;
  readonly checksOfSymptom: (symptom: SymptomAddress) => readonly Each[];
  readonly examplesOfForm: (answered: AnsweredForm) => readonly RecipeExample[];
  readonly formHome: (answered: AnsweredForm) => CheckContent | undefined;
  readonly catalogue: RuleSetContent<Each>["catalogue"];
} & ChainLookups;

export type RuleSetContent<Each extends CheckContent = CheckContent> = {
  readonly ruleSet: RuleSetIdentity;
  readonly catalogue: Omit<CatalogueContent, "checks"> & { readonly checks: readonly Each[] };
};

const createRunCatalogue = <Each extends CheckContent>(request: {
  readonly catalogues: readonly RuleSetContent<Each>[];
}): RuleSetContent<Each>["catalogue"] => {
  const { gives = [], receives = [] } = Object.groupBy(
    request.catalogues,
    ({ ruleSet }) => createRuleSetFacts({ ruleSet }).sharedRecordKinds,
  );
  const tool = gives[0]?.catalogue;
  const all = [...gives, ...receives].map(({ catalogue }) => catalogue);
  return {
    principles: all.flatMap(({ principles }) => principles),
    rules: all.flatMap(({ rules }) => rules),
    cases: all.flatMap(({ cases }) => cases),
    recipes: all.flatMap(({ recipes }) => recipes),
    symptoms: all.flatMap(({ symptoms }) => symptoms),
    checks: all.flatMap(({ checks }) => checks),
    recordKinds: tool?.recordKinds ?? [],
    reviewOnlyChecks: tool?.reviewOnlyChecks ?? [],
    namedBans: tool?.namedBans ?? [],
  };
};

export type QualifiedCheckAddress = {
  readonly ruleSet: RuleSetIdentity;
  readonly check: CheckAddressText;
};

export type ObservedCheck = QualifiedCheckAddress & { readonly engine: EngineId };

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

export type OwnedCheck = { readonly ruleSet: RuleSetIdentity; readonly check: CheckAddress };

export const listOwnedChecks = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): readonly OwnedCheck[] =>
  mapCataloguesToOwnedContents({
    catalogues: request.catalogues,
    contents: ({ checks }) => checks,
  }).map(({ ruleSet, content }) => ({ ruleSet, check: mapCheckToAddress({ check: content }) }));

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

const createChecksIndex = <Each extends CheckContent>(request: {
  readonly catalogues: readonly RuleSetContent<Each>[];
}): ReadonlyMap<string, readonly Each[]> =>
  Map.groupBy(
    request.catalogues.flatMap(({ catalogue }) => catalogue.checks),
    (check) => ownedNameText(check.symptom),
  );

type FormExample = {
  readonly check: string;
  readonly form: string;
  readonly example: RecipeExample;
};

const mapRecipeToFormExamples = (recipe: Recipe): readonly FormExample[] =>
  (recipe.examples ?? []).flatMap((example) =>
    example.answers.map(({ check, form }) => ({
      check: qualifiedCheckAddressOf({ check }),
      form,
      example,
    })),
  );

const createFormHomesIndex = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): ReadonlyMap<string, CheckContent> =>
  new Map(
    request.catalogues.flatMap(({ catalogue }) =>
      catalogue.checks.flatMap((check) =>
        check.forms.map(({ name }): readonly [string, CheckContent] => [
          ownedNameText({ ruleSet: check.symptom.ruleSet, name }),
          check,
        ]),
      ),
    ),
  );

const createExamplesIndex = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): ReadonlyMap<string, ReadonlyMap<string, readonly RecipeExample[]>> =>
  new Map(
    [
      ...Map.groupBy(
        request.catalogues.flatMap(({ catalogue }) =>
          catalogue.recipes.flatMap(mapRecipeToFormExamples),
        ),
        ({ check }) => check,
      ),
    ].map(([check, examples]): readonly [string, ReadonlyMap<string, readonly RecipeExample[]>] => [
      check,
      new Map(
        [...Map.groupBy(examples, ({ form }) => form)].map(
          ([form, formExamples]): readonly [string, readonly RecipeExample[]] => [
            form,
            [...new Set(formExamples.map(({ example }) => example))],
          ],
        ),
      ),
    ]),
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
  readonly leftToReview: ReadonlySet<string>;
}): RuleContent<keyof Symptom, Each>["check"] =>
  mapIndexToAccessor({
    index: createIndex({
      contents: request.checks,
      address: (check) => qualifiedCheckAddressOf({ check }),
    }),
    address: (check: CheckAddress) => qualifiedCheckAddressOf({ check }),
    miss: (check): CheckUnheld | CheckLeftToReview => ({
      kind: request.leftToReview.has(qualifiedCheckAddressOf({ check }))
        ? "check-left-to-review"
        : "check-unheld",
      check,
    }),
  });

const createCheckLookups = <Each extends CheckContent>(request: {
  readonly catalogues: readonly RuleSetContent<Each>[];
}): Pick<RuleContent<keyof Symptom, Each>, "check" | "checksOfSymptom"> => {
  const { catalogues } = request;
  const checksOfSymptom = createChecksIndex({ catalogues });
  return {
    check: createCheckAccessor({
      checks: catalogues.flatMap(({ catalogue }) => catalogue.checks),
      leftToReview: new Set(
        mapCataloguesToOwnedContents({
          catalogues,
          contents: ({ reviewOnlyChecks }) => reviewOnlyChecks,
        }).map(({ ruleSet, content }) => qualifiedAddressOf({ ruleSet, address: content })),
      ),
    }),
    checksOfSymptom: (symptom) => checksOfSymptom.get(ownedNameText(symptom)) ?? [],
  };
};

const createCaseUnheld = (owning: OwnedName): CaseUnheld => ({ kind: "case-unheld", case: owning });

const createCasesIndex = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): ReadonlyMap<string, Case> =>
  new Map(
    mapCataloguesToOwnedContents({
      catalogues: request.catalogues,
      contents: ({ cases }) => cases,
    }).map(({ ruleSet, content }): readonly [string, Case] => [
      ownedNameText({ ruleSet, name: content.name }),
      content,
    ]),
  );

const mapIndicatedToKey = (indicated: IndicatedAddress): string =>
  `${indicated.kind}/${ownedNameText(indicated)}`;

const mapPointsToAddresses = (request: {
  readonly points: readonly Pointed[];
}): readonly PointAddress[] => request.points.map((point) => mapPointToAddress({ point }));

const mapSymptomToLinks = (symptom: Symptom): SymptomLinks => ({
  symptom: mapSymptomToAddress({ symptom }),
  indications: symptom.mayIndicate.map((indication) => ({
    case: { ruleSet: indication.case.ruleSet, name: indication.case.name },
    points: mapPointsToAddresses(indication),
  })),
  recipes: symptom.recipes.map(({ ruleSet, name }) => ({ ruleSet, name })),
});

const mapLinksToIndicated = (links: SymptomLinks): readonly IndicatedAddress[] =>
  links.indications.flatMap((indication) => [
    { kind: "case", ...indication.case },
    ...indication.points,
  ]);

const createPointedIndex = <Holder>(request: {
  readonly holders: readonly Holder[];
  readonly pointed: (holder: Holder) => readonly IndicatedAddress[];
  readonly address: (holder: Holder) => OwnedName;
}): ReadonlyMap<string, readonly OwnedName[]> => {
  const grouped = Map.groupBy(
    request.holders.flatMap((holder) =>
      [...new Set(request.pointed(holder).map(mapIndicatedToKey))].map((key) => ({
        key,
        address: request.address(holder),
      })),
    ),
    ({ key }) => key,
  );
  return new Map(
    [...grouped].map(([key, entries]): readonly [string, readonly OwnedName[]] => [
      key,
      entries.map(({ address }) => address),
    ]),
  );
};

type ChainItems = {
  readonly checks: readonly CheckContent[];
  readonly symptoms: readonly Symptom[];
  readonly rules: readonly Rule[];
  readonly cases: readonly Case[];
  readonly principles: readonly Principle[];
};

const mapCataloguesToChainItems = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): ChainItems => {
  const all = request.catalogues.map(({ catalogue }) => catalogue);
  return {
    checks: all.flatMap((catalogue) => catalogue.checks),
    symptoms: all.flatMap((catalogue) => catalogue.symptoms),
    rules: all.flatMap((catalogue) => catalogue.rules),
    cases: mapCataloguesToOwnedContents({
      catalogues: request.catalogues,
      contents: (catalogue) => catalogue.cases,
    }).map(({ ruleSet, content }) => ({ ...content, ruleSet })),
    principles: all.flatMap((catalogue) => catalogue.principles),
  };
};

const mapItemsToAddresses = (request: {
  readonly kind: "symptom" | "rule" | "case" | "principle";
  readonly items: readonly OwnedName[];
}): readonly ItemAddress[] =>
  request.items.map(({ ruleSet, name }) => ({ kind: request.kind, ruleSet, name }));

const createItemAddresses = (request: { readonly items: ChainItems }): readonly ItemAddress[] => [
  ...request.items.checks.map((check): ItemAddress => ({
    kind: "check",
    check: mapCheckToAddress({ check }),
  })),
  ...mapItemsToAddresses({ kind: "symptom", items: request.items.symptoms }),
  ...mapItemsToAddresses({ kind: "rule", items: request.items.rules }),
  ...mapItemsToAddresses({ kind: "case", items: request.items.cases }),
  ...mapItemsToAddresses({ kind: "principle", items: request.items.principles }),
];

const createHeldLookups = (request: {
  readonly items: ChainItems;
}): Pick<ChainLookups, "rule" | "principle" | "symptomLinks" | "caseOwes"> => ({
  rule: createOwnedNameAccessor({
    contents: request.items.rules,
    miss: (rule): RuleUnheld => ({ kind: "rule-unheld", rule }),
  }),
  principle: createOwnedNameAccessor({
    contents: request.items.principles,
    miss: (principle): PrincipleUnheld => ({ kind: "principle-unheld", principle }),
  }),
  symptomLinks: mapIndexToAccessor({
    index: new Map(
      request.items.symptoms.map((symptom) => [ownedNameText(symptom), mapSymptomToLinks(symptom)]),
    ),
    address: (symptom: SymptomAddress) => ownedNameText(symptom),
    miss: createSymptomUnheld,
  }),
  caseOwes: mapIndexToAccessor({
    index: new Map(
      request.items.cases.map((owning): readonly [string, readonly PointAddress[]] => [
        ownedNameText(owning),
        mapPointsToAddresses({ points: owning.owes }),
      ]),
    ),
    address: (owning: OwnedName) => ownedNameText(owning),
    miss: createCaseUnheld,
  }),
});

const createPointingLookups = (request: {
  readonly items: ChainItems;
}): Pick<ChainLookups, "indicatingSymptoms" | "owingCases" | "principleRules"> => {
  const indicating = createPointedIndex({
    holders: request.items.symptoms.map(mapSymptomToLinks),
    pointed: mapLinksToIndicated,
    address: (links) => links.symptom,
  });
  const owing = createPointedIndex({
    holders: request.items.cases,
    pointed: ({ owes }) => mapPointsToAddresses({ points: owes }),
    address: ({ ruleSet, name }) => ({ ruleSet, name }),
  });
  const principleRules = Map.groupBy(request.items.rules, (rule) => ownedNameText(rule.principle));
  return {
    indicatingSymptoms: (indicated) => indicating.get(mapIndicatedToKey(indicated)) ?? [],
    owingCases: (point) => owing.get(mapIndicatedToKey(point)) ?? [],
    principleRules: (principle) =>
      (principleRules.get(ownedNameText(principle)) ?? []).map(({ ruleSet, name }) => ({
        ruleSet,
        name,
      })),
  };
};

const createChainLookups = (request: {
  readonly catalogues: readonly RuleSetContent[];
}): ChainLookups => {
  const items = mapCataloguesToChainItems(request);
  return {
    ...createHeldLookups({ items }),
    ...createPointingLookups({ items }),
    itemAddresses: createItemAddresses({ items }),
  };
};

export const createRuleContent = <Each extends CheckContent>(request: {
  readonly catalogues: readonly RuleSetContent<Each>[];
}): RuleContent<keyof Symptom, Each> => {
  const { catalogues } = request;
  const examples = createExamplesIndex({ catalogues });
  const formHomes = createFormHomesIndex({ catalogues });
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
    formHome: ({ check, form }) =>
      formHomes.get(ownedNameText({ ruleSet: check.symptom.ruleSet, name: form })),
    symptom: createOwnedNameAccessor({
      contents: catalogues.flatMap(({ catalogue }) => catalogue.symptoms),
      miss: createSymptomUnheld,
    }),
    recipe: createOwnedNameAccessor({
      contents: catalogues.flatMap(({ catalogue }) => catalogue.recipes),
      miss: (recipe): RecipeUnheld => ({ kind: "recipe-unheld", recipe }),
    }),
    case: mapIndexToAccessor({
      index: createCasesIndex({ catalogues }),
      address: (owning: OwnedName) => ownedNameText(owning),
      miss: createCaseUnheld,
    }),
    ...createChainLookups({ catalogues }),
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

type BoundCheck = { readonly engines: readonly Engine[] };

export const mapCheckToBoundEngines = (request: {
  readonly check: BoundCheck;
  readonly engine: string;
}): readonly Engine[] => request.check.engines.filter(({ name }) => name === request.engine);

export type EngineNotOfCheck = {
  readonly kind: "engine-not-of-check";
  readonly engines: readonly EngineId[];
};

export const readEngineOfCheck = (request: {
  readonly check: BoundCheck;
  readonly engine: string;
}): Result<EngineId, EngineNotOfCheck> => {
  const [bound] = mapCheckToBoundEngines(request);
  return bound === undefined
    ? {
        outcome: "failed",
        error: {
          kind: "engine-not-of-check",
          engines: request.check.engines.map(({ name }) => name),
        },
      }
    : { outcome: "ok", value: bound.name };
};

export const mapCheckToEngineBinding = (request: {
  readonly check: BoundCheck;
  readonly engine: EngineId;
}): EngineBinding => (mapCheckToBoundEngines(request).length > 0 ? "bound" : "unbound");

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
    checkOnEngine: ({ ruleSet, check: address, engine }) => {
      const observed = { ruleSet, check: address, engine };
      const check = index.get(qualifiedAddressOf({ ruleSet, address }));
      if (check === undefined) {
        return { outcome: "failed", error: { kind: "observed-check-unheld", observed } };
      }
      return mapCheckToEngineBinding({ check, engine: engine }) === "bound"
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

export const createHeldCheckContent = <Field extends keyof Symptom>(request: {
  readonly checks: readonly HeldCheck<Field>[];
}): Pick<RuleContent<keyof Symptom, HeldCheck<Field>>, "check"> => ({
  check: createCheckAccessor({ checks: request.checks, leftToReview: new Set() }),
});

export const listOtherChecksOfSymptoms = (request: {
  readonly content: Pick<RuleContent, "catalogue">;
  readonly checks: readonly CheckAddress[];
}): readonly CheckAddress[] => {
  const symptoms = new Set(request.checks.map(({ symptom }) => ownedNameText(symptom)));
  const given = new Set(request.checks.map((check) => qualifiedCheckAddressOf({ check })));
  return request.content.catalogue.checks
    .filter(
      (check) =>
        symptoms.has(ownedNameText(check.symptom)) &&
        !given.has(qualifiedCheckAddressOf({ check })),
    )
    .map((check) => mapCheckToAddress({ check }));
};
