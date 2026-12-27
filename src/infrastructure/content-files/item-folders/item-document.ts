import type { CatalogueReadFailure } from "../../../domain/language-layer/catalogue-failure.ts";
import {
  mapCheckNamesToAddressText,
  type CheckAddressText,
  type CheckNames,
  mapCheckToAddressText,
  createCheckNames,
} from "../../../domain/language-layer/check-address-text.ts";
import type { ItemFault } from "../../../domain/language-layer/item-fault.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { FormatsOfToday } from "../../upgrade/version-one-names/version-one-names.ts";
import {
  type CatalogueFile,
  recordKindNameSchema,
  SUPPORTED_VERSION,
} from "../symptom-catalogues/symptom-catalogue-wire.ts";
import type { ItemFacts } from "./item-facts.ts";

export type PlacedItem = {
  readonly name: string;
  readonly sourceFile?: string;
  readonly title: string;
  readonly item: ItemFacts;
};

export type HeldBesideItems = {
  readonly clauses: CatalogueFile["clauses"];
  readonly clauseOfCheck: ReadonlyMap<string, ClauseAddress>;
  readonly checkForms: ReadonlyMap<CheckAddressText, readonly string[]>;
  readonly formatsOfToday: FormatsOfToday;
};

type OfKind<Kind extends ItemFacts["kind"]> = PlacedItem & {
  readonly item: Extract<ItemFacts, { readonly kind: Kind }>;
};

type Assembled<Value> = Result<Value, ItemFault>;

const ofKind =
  <Kind extends ItemFacts["kind"]>(kind: Kind) =>
  (placed: PlacedItem): placed is OfKind<Kind> =>
    placed.item.kind === kind;

const allAssembled = <Value>(assembled: readonly Assembled<Value>[]): Assembled<Value[]> => {
  const failure = assembled.find((each) => each.outcome === "failed");
  return failure?.outcome === "failed"
    ? failure
    : {
        outcome: "ok",
        value: assembled.flatMap((each) => (each.outcome === "ok" ? [each.value] : [])),
      };
};

export type ReadCheckForms = (check: CheckNames) => Result<readonly string[], CatalogueReadFailure>;

export const readFormsOfCheckItems = (request: {
  readonly items: readonly PlacedItem[];
  readonly readCheckForms: ReadCheckForms;
}): Result<ReadonlyMap<CheckAddressText, readonly string[]>, CatalogueReadFailure> => {
  const held = everyOk({
    entries: request.items.flatMap((placed) => {
      const check =
        placed.item.kind === "check"
          ? createCheckNames({ symptom: placed.item.within, check: placed.name })
          : undefined;
      return check === undefined ? [] : [check];
    }),
    resolve: (
      check,
    ): Result<readonly [CheckAddressText, readonly string[]], CatalogueReadFailure> => {
      const forms = request.readCheckForms(check);
      return forms.outcome === "failed"
        ? forms
        : { outcome: "ok", value: [mapCheckNamesToAddressText(check), forms.value] };
    },
  });
  return held.outcome === "failed"
    ? held
    : { outcome: "ok", value: new Map(held.value.filter(([, forms]) => forms.length > 0)) };
};

const createCatalogueRecordKind = (request: {
  readonly placed: OfKind<"record-kind">;
  readonly formatsOfToday: FormatsOfToday;
}): Assembled<CatalogueFile["recordKinds"][number]> => {
  const { placed } = request;
  const name = recordKindNameSchema.safeParse(placed.name);
  return name.success
    ? {
        outcome: "ok",
        value: {
          name: name.data,
          title: placed.title,
          ...placed.item.facts,
          todaysFormat: request.formatsOfToday[name.data] ?? "none-yet",
        },
      }
    : { outcome: "failed", error: { kind: "record-kind-unknown", name: placed.name } };
};

const ruleOf = (placed: OfKind<"rule">): CatalogueFile["rules"][number] => ({
  name: placed.name,
  title: placed.title,
  principle: placed.item.facts.principle,
  standing: placed.item.facts.standing,
});

const createCatalogueCheck = (request: {
  readonly placed: OfKind<"check">;
  readonly beside: HeldBesideItems;
}): CatalogueFile["checks"][number] => {
  const symptom = request.placed.item.within;
  const name = request.placed.name;
  const address = mapCheckToAddressText({ check: { name, symptom: { name: symptom } } });
  const clause = request.beside.clauseOfCheck.get(address);
  const forms = request.beside.checkForms.get(address);
  return {
    symptom,
    name,
    ...(clause === undefined ? {} : { clause }),
    ...(forms === undefined ? {} : { forms: [...forms] }),
    ...request.placed.item.facts,
  };
};

type ExampleWire = NonNullable<CatalogueFile["recipes"][number]["examples"]>[number];

const listExamplesOfRecipe = (request: {
  readonly examples: readonly OfKind<"example">[];
  readonly recipe: string;
}): ExampleWire[] =>
  request.examples
    .filter((placed) => placed.item.within === request.recipe)
    .map((placed) => ({ name: placed.name, title: placed.title, ...placed.item.facts }));

const createCatalogueRecipe = (request: {
  readonly placed: OfKind<"recipe">;
  readonly examples: readonly OfKind<"example">[];
}): CatalogueFile["recipes"][number] => {
  const { placed } = request;
  const examples = listExamplesOfRecipe({ examples: request.examples, recipe: placed.name });
  return {
    name: placed.name,
    title: placed.title,
    ...placed.item.facts,
    ...(examples.length === 0 ? {} : { examples }),
  };
};

const findExampleWithoutRecipe = (request: {
  readonly examples: readonly OfKind<"example">[];
  readonly recipes: readonly OfKind<"recipe">[];
}): OfKind<"example"> | undefined =>
  request.examples.find(
    (placed) => !request.recipes.some(({ name }) => name === placed.item.within),
  );

const mapChecksToUnheld = (request: {
  readonly checks: readonly CatalogueFile["checks"][number][];
  readonly clauseOfCheck: ReadonlyMap<string, ClauseAddress>;
}): readonly string[] => {
  const held = new Set<string>(
    request.checks.map((check) =>
      mapCheckToAddressText({ check: { name: check.name, symptom: { name: check.symptom } } }),
    ),
  );
  return [...request.clauseOfCheck.keys()].filter((address) => !held.has(address));
};

export const createCatalogueFile = (request: {
  readonly items: readonly PlacedItem[];
  readonly beside: HeldBesideItems;
}): Assembled<CatalogueFile> => {
  const { items, beside } = request;
  const recordKinds = allAssembled(
    items
      .filter(ofKind("record-kind"))
      .map((placed) =>
        createCatalogueRecordKind({ placed, formatsOfToday: beside.formatsOfToday }),
      ),
  );
  if (recordKinds.outcome === "failed") {
    return recordKinds;
  }
  const checks = items
    .filter(ofKind("check"))
    .map((placed) => createCatalogueCheck({ placed, beside }));
  const [unheld] = mapChecksToUnheld({ checks, clauseOfCheck: beside.clauseOfCheck });
  if (unheld !== undefined) {
    return { outcome: "failed", error: { kind: "check-unheld", check: unheld } };
  }
  const recipes = items.filter(ofKind("recipe"));
  const examples = items.filter(ofKind("example"));
  const stray = findExampleWithoutRecipe({ examples, recipes });
  if (stray !== undefined) {
    return {
      outcome: "failed",
      error: { kind: "recipe-unheld", recipe: stray.item.within, example: stray.name },
    };
  }
  const rules = items.filter(ofKind("rule"));
  return {
    outcome: "ok",
    value: {
      version: SUPPORTED_VERSION,
      principles: items
        .filter(ofKind("principle"))
        .map((placed) => ({ name: placed.name, title: placed.title })),
      rules: rules.map(ruleOf),
      cases: items
        .filter(ofKind("case"))
        .map((placed) => ({ name: placed.name, title: placed.title, ...placed.item.facts })),
      recipes: recipes.map((placed) => createCatalogueRecipe({ placed, examples })),
      recordKinds: recordKinds.value,
      symptoms: items
        .filter(ofKind("symptom"))
        .map((placed) => ({ name: placed.name, title: placed.title, ...placed.item.facts })),
      clauses: beside.clauses,
      checks,
      namedBans: rules
        .flatMap((placed) => placed.item.facts.namedBans ?? [])
        .map((outsideDependency) => ({ outsideDependency })),
    },
  };
};
