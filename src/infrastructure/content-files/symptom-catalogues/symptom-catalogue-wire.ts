import { z } from "zod";

import {
  RECORD_KIND_NAMES,
  SEEN_BY_KINDS,
  STANDINGS,
} from "../../../domain/language-layer/authored-item-types.ts";
import {
  type BindingFault,
  listDivergentBindings,
  listUnreportedBindings,
} from "../../../domain/language-layer/binding-invariants.ts";
import { findCaseNameFaults } from "../../../domain/language-layer/case-name.ts";
import { CATALOGUE_NAME } from "../../../domain/language-layer/catalogue-name.ts";
import {
  type CheckAddressText,
  type CheckNames,
  mapTextToCheckNames,
  mapCheckToAddressText,
} from "../../../domain/language-layer/check-address-text.ts";
import {
  type CheckFormsFault,
  createCheckForms,
} from "../../../domain/language-layer/check-forms.ts";
import {
  createUnowedPointFault,
  findOwedPoint,
  type OwedPoint,
} from "../../../domain/language-layer/owed-points.ts";
import {
  type ExampleFault,
  findExampleFaults,
} from "../../../domain/language-layer/recipe-examples.ts";
import {
  findRecipeFaults,
  type RecipeFault,
  type ServingRecipe,
} from "../../../domain/language-layer/recipe-reach.ts";
import {
  createRuleContent,
  mapSymptomToPoints,
  type RuleContent,
} from "../../../domain/language-layer/rule-content.ts";
import { SPECIFICS } from "../../../domain/language-layer/specifics.ts";
import {
  TODAYS_RECORD_FORMATS,
  type Case,
  type CatalogueContent,
  type CheckContent,
  mapSymptomToAddress,
  type CorrectUse,
  type Indication,
  type NamedBan,
  type Pointed,
  type Principle,
  type Recipe,
  type RecipeExample,
  type RecordKind,
  type Rule,
  type Symptom,
  type SymptomAddress,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { UnconvertedText } from "../../../domain/report/unconverted-text.ts";
import type { Result } from "../../../domain/result.ts";
import type {
  ClauseAddress,
  RuleSetIdentity,
} from "../../../domain/rule-set/clause-address-types.ts";
import {
  clauseAddressText,
  compareClauseAddresses,
} from "../../../domain/rule-set/clause-address.ts";
import { clauseAddressSchema } from "../../discipline-exceptions-folder/clause-address.ts";
import { CHECK_ADDRESS_FORMAT } from "../document-fields.ts";

export const SUPPORTED_VERSION = 1;

const NOT_A_CATALOGUE_NAME = "is not a lower-case hyphenated name";

export const catalogueNameSchema = z
  .string()
  .regex(new RegExp(`^${CATALOGUE_NAME}$`), { error: NOT_A_CATALOGUE_NAME });

const textSchema = z.string().min(1);

const standingSchema = z.enum(STANDINGS);

export const recordKindNameSchema = z.enum(RECORD_KIND_NAMES);

export const pointedWireSchema = z.union([
  z.strictObject({ rule: catalogueNameSchema }),
  z.strictObject({ principle: catalogueNameSchema }),
]);

export const caseWireSchema = z.strictObject({
  name: catalogueNameSchema,
  title: textSchema,
  standing: standingSchema,
  owes: z.array(pointedWireSchema).min(1),
});

export const specificSchema = z.enum(SPECIFICS);

const specificsSchema = z.array(specificSchema).min(1);

const correctUseWireSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    situation: textSchema,
    kind: z.literal("authorised-location"),
    at: textSchema.optional(),
    binds: specificsSchema.optional(),
  }),
  z.strictObject({
    situation: textSchema,
    kind: recordKindNameSchema.exclude(["authorised-location"]),
    at: textSchema.optional(),
  }),
]);

export const seenBySchema = z.enum(SEEN_BY_KINDS);

export const reportsSchema = z.enum(["seen", "seen-to-breach"]);

export const symptomWireSchema = z.strictObject({
  name: catalogueNameSchema,
  title: textSchema,
  group: textSchema,
  seen: textSchema,
  mayIndicate: z
    .array(
      z.strictObject({
        case: catalogueNameSchema,
        situation: textSchema.optional(),
        quote: textSchema.optional(),
        points: z.array(pointedWireSchema).min(1),
      }),
    )
    .min(1),
  breachUsuallySits: textSchema,
  seenBy: z.array(seenBySchema).min(1),
  reports: reportsSchema.optional(),
  recipes: z.array(catalogueNameSchema),
  correctUses: z.array(correctUseWireSchema),
  howItIsSeen: textSchema.optional(),
  breachACheckCouldName: textSchema.optional(),
  toNameTheBreach: textSchema.optional(),
});

export const sightWireSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("one-symptom"), symptom: catalogueNameSchema }),
  z.strictObject({
    kind: z.literal("symptom-by-form"),
    forms: z.array(z.strictObject({ form: textSchema, symptom: catalogueNameSchema })).min(1),
  }),
  z.strictObject({
    kind: z.literal("method"),
    recipe: catalogueNameSchema,
    outcomeSeenBy: z.array(catalogueNameSchema).min(1),
  }),
  z.strictObject({ kind: z.literal("outside-the-cases") }),
]);

export const recordKindWireSchema = z.strictObject({
  name: recordKindNameSchema,
  title: textSchema,
  phrase: textSchema,
  todaysFormat: z.enum(TODAYS_RECORD_FORMATS),
});

export const checkWireSchema = z.strictObject({
  symptom: catalogueNameSchema,
  name: catalogueNameSchema,
  clause: clauseAddressSchema.optional(),
  forms: z.array(textSchema).optional(),
  fixes: z.record(z.string(), textSchema).optional(),
  findingSpecifics: specificsSchema.optional(),
  flagsBeyondTheSymptom: textSchema.optional(),
  misses: textSchema.optional(),
  settingsTracedTo: textSchema.optional(),
});

const checkNamesSchema = z.string().transform((text, context): CheckNames => {
  const names = mapTextToCheckNames({ text });
  if (names !== undefined) {
    return names;
  }
  context.addIssue({
    code: "invalid_format",
    format: CHECK_ADDRESS_FORMAT,
    input: text,
    message: "is not a check address, <symptom>#<check>",
  });
  return z.NEVER;
});

export const recipeExampleWireSchema = z.strictObject({
  name: catalogueNameSchema,
  title: textSchema,
  answers: z.array(z.strictObject({ check: checkNamesSchema, form: textSchema })).min(1),
});

export const catalogueFileSchema = z.strictObject({
  version: z.literal(SUPPORTED_VERSION),
  principles: z.array(z.strictObject({ name: catalogueNameSchema, title: textSchema })),
  rules: z.array(
    z.strictObject({
      name: catalogueNameSchema,
      title: textSchema,
      principle: catalogueNameSchema,
      standing: standingSchema,
    }),
  ),
  cases: z.array(caseWireSchema),
  recipes: z.array(
    z.strictObject({
      name: catalogueNameSchema,
      title: textSchema,
      serves: z.array(pointedWireSchema).min(1),
      standing: standingSchema,
      reason: z.strictObject({ text: textSchema, standing: standingSchema }),
      examples: z.array(recipeExampleWireSchema).optional(),
    }),
  ),
  recordKinds: z.array(recordKindWireSchema),
  symptoms: z.array(symptomWireSchema),
  clauses: z.array(z.strictObject({ clause: clauseAddressSchema, sight: sightWireSchema })),
  checks: z.array(checkWireSchema),
  namedBans: z.array(z.strictObject({ outsideDependency: textSchema })),
});

export type CatalogueFile = z.infer<typeof catalogueFileSchema>;

type PrincipleWire = CatalogueFile["principles"][number];

type RuleWire = CatalogueFile["rules"][number];

type CaseWire = z.infer<typeof caseWireSchema>;

type RecipeWire = CatalogueFile["recipes"][number];

type RecipeExampleWire = z.infer<typeof recipeExampleWireSchema>;

type RecordKindWire = z.infer<typeof recordKindWireSchema>;

export type SymptomWire = z.infer<typeof symptomWireSchema>;

type PointedWire = z.infer<typeof pointedWireSchema>;

type CorrectUseWire = z.infer<typeof correctUseWireSchema>;

type SightWire = z.infer<typeof sightWireSchema>;

type CheckWire = z.infer<typeof checkWireSchema>;

type FormSight = { readonly form: string; readonly symptom: SymptomAddress };

type ClauseSight =
  | { readonly kind: "one-symptom"; readonly symptom: SymptomAddress }
  | { readonly kind: "symptom-by-form"; readonly forms: readonly FormSight[] }
  | {
      readonly kind: "method";
      readonly recipe: Recipe;
      readonly outcomeSeenBy: readonly SymptomAddress[];
    }
  | { readonly kind: "outside-the-cases" };

type CataloguedClause = { readonly clause: ClauseAddress; readonly sight: ClauseSight };

type NamedBanWire = CatalogueFile["namedBans"][number];

type Resolution<Value> = Result<Value, readonly string[]>;

const resolved = <Value>(found: Value): Resolution<Value> => ({ outcome: "ok", value: found });

const faultsOf = <Value>(resolution: Resolution<Value>): readonly string[] =>
  resolution.outcome === "failed" ? resolution.error : [];

const allResolved = <Value>(
  resolutions: readonly Resolution<Value>[],
): Resolution<readonly Value[]> => {
  const faults = resolutions.flatMap(faultsOf);
  return faults.length > 0
    ? { outcome: "failed", error: faults }
    : resolved(
        resolutions.flatMap((resolution) =>
          resolution.outcome === "ok" ? [resolution.value] : [],
        ),
      );
};

const mapped = <From, To>(request: {
  readonly resolution: Resolution<From>;
  readonly to: (from: From) => To;
}): Resolution<To> =>
  request.resolution.outcome === "failed"
    ? request.resolution
    : resolved(request.to(request.resolution.value));

const entryNamed = <Entry extends { readonly name: string }>(request: {
  readonly entries: readonly Entry[];
  readonly name: string;
  readonly refusal: string;
}): Resolution<Entry> => {
  const entry = request.entries.find((candidate) => candidate.name === request.name);
  return entry === undefined ? { outcome: "failed", error: [request.refusal] } : resolved(entry);
};

const notHeldRefusal = (request: { readonly listing: string; readonly name: string }): string =>
  `${request.listing} names ${request.name}, which the catalogue does not hold`;

const heldEntryNamed = <Entry extends { readonly name: string }>(request: {
  readonly listing: string;
  readonly entries: readonly Entry[];
  readonly name: string;
}): Resolution<Entry> => entryNamed({ ...request, refusal: notHeldRefusal(request) });

type Pointable = { readonly principles: readonly Principle[]; readonly rules: readonly Rule[] };

type Definitions = Pointable & {
  readonly cases: readonly Case[];
  readonly recipes: readonly Recipe[];
  readonly recordKinds: readonly RecordKind[];
};

const createPrinciple = (request: {
  readonly wire: PrincipleWire;
  readonly ruleSet: RuleSetIdentity;
}): Principle => ({ ruleSet: request.ruleSet, name: request.wire.name, title: request.wire.title });

const ITEM_PAGE_EXTENSION = ".md";

const createExamplePage = (request: {
  readonly recipe: string;
  readonly example: string;
}): string => `${request.recipe}/${request.example}${ITEM_PAGE_EXTENSION}`;

const mapWireToRecipeExample = (request: {
  readonly wire: RecipeExampleWire;
  readonly recipe: string;
  readonly ruleSet: RuleSetIdentity;
}): RecipeExample => ({
  name: request.wire.name,
  page: createExamplePage({ recipe: request.recipe, example: request.wire.name }),
  answers: request.wire.answers.map(({ check, form }) => ({
    check: { name: check.check, symptom: { ruleSet: request.ruleSet, name: check.symptom } },
    form,
  })),
});

const recipeOf = (request: {
  readonly wire: RecipeWire;
  readonly ruleSet: RuleSetIdentity;
}): Recipe => ({
  ruleSet: request.ruleSet,
  name: request.wire.name,
  title: request.wire.title,
  standing: request.wire.standing,
  reason: { text: request.wire.reason.text, standing: request.wire.reason.standing },
  ...(request.wire.examples === undefined
    ? {}
    : {
        examples: request.wire.examples.map((wire) =>
          mapWireToRecipeExample({
            wire,
            recipe: request.wire.name,
            ruleSet: request.ruleSet,
          }),
        ),
      }),
});

const recordKindOf = (wire: RecordKindWire): RecordKind => ({
  name: wire.name,
  title: wire.title,
  phrase: wire.phrase,
  todaysFormat: wire.todaysFormat,
});

const namedBanOf = (wire: NamedBanWire): NamedBan => ({
  outsideDependency: wire.outsideDependency,
});

const createRule = (request: {
  readonly wire: RuleWire;
  readonly ruleSet: RuleSetIdentity;
  readonly principles: readonly Principle[];
}): Resolution<Rule> =>
  mapped({
    resolution: heldEntryNamed({
      listing: "rules",
      entries: request.principles,
      name: request.wire.principle,
    }),
    to: (principle) => ({
      ruleSet: request.ruleSet,
      name: request.wire.name,
      title: request.wire.title,
      principle,
      standing: request.wire.standing,
    }),
  });

const pointedOf = (request: {
  readonly listing: string;
  readonly point: PointedWire;
  readonly pointable: Pointable;
}): Resolution<Pointed> =>
  "rule" in request.point
    ? mapped({
        resolution: heldEntryNamed({
          listing: request.listing,
          entries: request.pointable.rules,
          name: request.point.rule,
        }),
        to: (rule): Pointed => ({ kind: "rule", rule }),
      })
    : mapped({
        resolution: heldEntryNamed({
          listing: request.listing,
          entries: request.pointable.principles,
          name: request.point.principle,
        }),
        to: (principle): Pointed => ({ kind: "principle", principle }),
      });

const resolveServes = (request: {
  readonly wire: RecipeWire;
  readonly pointable: Pointable;
}): Resolution<readonly Pointed[]> =>
  allResolved(
    request.wire.serves.map((point) =>
      pointedOf({ listing: "recipes", point, pointable: request.pointable }),
    ),
  );

const createCase = (request: {
  readonly wire: CaseWire;
  readonly ruleSet: RuleSetIdentity;
  readonly pointable: Pointable;
}): Resolution<Case> => {
  const owes = allResolved(
    request.wire.owes.map((point) =>
      pointedOf({ listing: "cases", point, pointable: request.pointable }),
    ),
  );
  const nameFaults = findCaseNameFaults(request.wire);
  return owes.outcome === "failed" || nameFaults.length > 0
    ? { outcome: "failed", error: [...nameFaults, ...faultsOf(owes)] }
    : resolved({
        ruleSet: request.ruleSet,
        name: request.wire.name,
        title: request.wire.title,
        standing: request.wire.standing,
        owes: owes.value,
      });
};

const requiredRecordKindFaultsOf = (recordKinds: readonly RecordKind[]): readonly string[] =>
  ["debt", "authorised-location"].flatMap((name) =>
    recordKinds.some((kind) => kind.name === name)
      ? []
      : [`recordKinds holds no ${name}, which every symptom takes`],
  );

const createPointable = (request: {
  readonly file: CatalogueFile;
  readonly ruleSet: RuleSetIdentity;
}): Resolution<Pointable> => {
  const { ruleSet } = request;
  const principles = request.file.principles.map((wire) => createPrinciple({ wire, ruleSet }));
  return mapped({
    resolution: allResolved(
      request.file.rules.map((wire) => createRule({ wire, ruleSet, principles })),
    ),
    to: (rules) => ({ principles, rules }),
  });
};

const recordKindsOf = (request: {
  readonly file: CatalogueFile;
  readonly inheritedRecordKinds: readonly RecordKind[];
}): readonly RecordKind[] => {
  const own = request.file.recordKinds.map(recordKindOf);
  return [
    ...request.inheritedRecordKinds.filter(
      (inherited) => !own.some((kind) => kind.name === inherited.name),
    ),
    ...own,
  ];
};

const createDefinitions = (request: {
  readonly file: CatalogueFile;
  readonly ruleSet: RuleSetIdentity;
  readonly inheritedRecordKinds: readonly RecordKind[];
}): Resolution<Definitions> => {
  const pointable = createPointable(request);
  if (pointable.outcome === "failed") {
    return pointable;
  }
  const recordKinds = recordKindsOf(request);
  const cases = allResolved(
    request.file.cases.map((wire) =>
      createCase({ wire, ruleSet: request.ruleSet, pointable: pointable.value }),
    ),
  );
  const recordKindFaults = requiredRecordKindFaultsOf(recordKinds);
  const served = allResolved(
    request.file.recipes.map((wire) => resolveServes({ wire, pointable: pointable.value })),
  );
  return cases.outcome === "failed" || recordKindFaults.length > 0 || served.outcome === "failed"
    ? {
        outcome: "failed",
        error: [...faultsOf(cases), ...recordKindFaults, ...faultsOf(served)],
      }
    : resolved({
        ...pointable.value,
        cases: cases.value,
        recipes: request.file.recipes.map((wire) => recipeOf({ wire, ruleSet: request.ruleSet })),
        recordKinds,
      });
};

export const mapWireToOwedPoint = (request: { readonly point: PointedWire }): OwedPoint =>
  "rule" in request.point
    ? { kind: "rule", name: request.point.rule }
    : { kind: "principle", name: request.point.principle };

const mapPointedToOwedPoint = (point: Pointed): OwedPoint =>
  point.kind === "rule"
    ? { kind: "rule", name: point.rule.name }
    : { kind: "principle", name: point.principle.name };

const resolveOwedPoint = (request: {
  readonly symptom: string;
  readonly owing: Case;
  readonly point: PointedWire;
}): Resolution<Pointed> => {
  const wanted = mapWireToOwedPoint({ point: request.point });
  const owed = findOwedPoint({
    owes: request.owing.owes,
    point: wanted,
    mapOwedToPoint: mapPointedToOwedPoint,
  });
  return owed === undefined
    ? {
        outcome: "failed",
        error: [
          createUnowedPointFault({
            symptom: request.symptom,
            owing: request.owing.name,
            point: wanted,
          }),
        ],
      }
    : resolved(owed);
};

const indicationOf = (request: {
  readonly symptom: string;
  readonly indication: SymptomWire["mayIndicate"][number];
  readonly definitions: Definitions;
}): Resolution<Indication> => {
  const indicated = heldEntryNamed({
    listing: "symptoms",
    entries: request.definitions.cases,
    name: request.indication.case,
  });
  if (indicated.outcome === "failed") {
    return indicated;
  }
  return mapped({
    resolution: allResolved(
      request.indication.points.map((point) =>
        resolveOwedPoint({ symptom: request.symptom, owing: indicated.value, point }),
      ),
    ),
    to: (points): Indication =>
      request.indication.situation === undefined
        ? { case: indicated.value, points }
        : { case: indicated.value, situation: request.indication.situation, points },
  });
};

const mapWireToCorrectUse = (request: {
  readonly use: CorrectUseWire;
  readonly kind: RecordKind;
}): CorrectUse => {
  const { use, kind } = request;
  const at = use.at === undefined ? {} : { at: use.at };
  const { name } = kind;
  if (name === "authorised-location") {
    return {
      situation: use.situation,
      kind: { ...kind, name },
      ...at,
      binds: "binds" in use ? (use.binds ?? []) : [],
    };
  }
  return { situation: use.situation, kind: { ...kind, name }, ...at };
};

const resolveCorrectUse = (request: {
  readonly use: CorrectUseWire;
  readonly definitions: Definitions;
}): Resolution<CorrectUse> =>
  mapped({
    resolution: heldEntryNamed({
      listing: "symptoms",
      entries: request.definitions.recordKinds,
      name: request.use.kind,
    }),
    to: (kind) => mapWireToCorrectUse({ use: request.use, kind }),
  });

const mapBindingFaultToText = (request: { readonly fault: BindingFault }): string => {
  const { fault } = request;
  switch (fault.kind) {
    case "divergent-bindings":
      return `${fault.symptom} has authorised-location correct uses that bind differently`;
    case "binding-not-reported":
      return `${fault.symptom} binds ${fault.specific}, which none of its checks reports`;
  }
};

const symptomOf = (request: {
  readonly wire: SymptomWire;
  readonly definitions: Definitions;
  readonly ruleSet: RuleSetIdentity;
}): Resolution<Symptom> => {
  const { wire, definitions } = request;
  const mayIndicate = allResolved(
    wire.mayIndicate.map((indication) =>
      indicationOf({ symptom: wire.name, indication, definitions }),
    ),
  );
  const recipes = allResolved(
    wire.recipes.map((name) =>
      heldEntryNamed({ listing: "symptoms", entries: definitions.recipes, name }),
    ),
  );
  const correctUses = allResolved(
    wire.correctUses.map((use) => resolveCorrectUse({ use, definitions })),
  );
  if (
    mayIndicate.outcome === "failed" ||
    recipes.outcome === "failed" ||
    correctUses.outcome === "failed"
  ) {
    return {
      outcome: "failed",
      error: [...faultsOf(mayIndicate), ...faultsOf(recipes), ...faultsOf(correctUses)],
    };
  }
  const symptom: Symptom = {
    ruleSet: request.ruleSet,
    name: wire.name,
    title: wire.title,
    seen: wire.seen,
    mayIndicate: mayIndicate.value,
    breachUsuallySits: wire.breachUsuallySits,
    recipes: recipes.value,
    correctUses: correctUses.value,
  };
  const divergent = listDivergentBindings({
    symptom: mapSymptomToAddress({ symptom }),
    correctUses: symptom.correctUses,
  });
  return divergent.length > 0
    ? { outcome: "failed", error: divergent.map((fault) => mapBindingFaultToText({ fault })) }
    : resolved(symptom);
};

type Sighting = { readonly symptoms: readonly Symptom[]; readonly recipes: readonly Recipe[] };

const sightedSymptomOf = (
  request: Sighting & { readonly name: string },
): Resolution<SymptomAddress> =>
  mapped({
    resolution: heldEntryNamed({
      listing: "clauses",
      entries: request.symptoms,
      name: request.name,
    }),
    to: (symptom) => mapSymptomToAddress({ symptom }),
  });

const methodSightOf = (
  request: Sighting & { readonly sight: Extract<SightWire, { readonly kind: "method" }> },
): Resolution<ClauseSight> => {
  const recipe = heldEntryNamed({
    listing: "clauses",
    entries: request.recipes,
    name: request.sight.recipe,
  });
  const outcomeSeenBy = allResolved(
    request.sight.outcomeSeenBy.map((name) => sightedSymptomOf({ ...request, name })),
  );
  return recipe.outcome === "failed" || outcomeSeenBy.outcome === "failed"
    ? { outcome: "failed", error: [...faultsOf(recipe), ...faultsOf(outcomeSeenBy)] }
    : resolved({ kind: "method", recipe: recipe.value, outcomeSeenBy: outcomeSeenBy.value });
};

const sightOf = (request: Sighting & { readonly sight: SightWire }): Resolution<ClauseSight> => {
  const { sight } = request;
  switch (sight.kind) {
    case "one-symptom":
      return mapped({
        resolution: sightedSymptomOf({ ...request, name: sight.symptom }),
        to: (symptom): ClauseSight => ({ kind: "one-symptom", symptom }),
      });
    case "symptom-by-form":
      return mapped({
        resolution: allResolved(
          sight.forms.map((form) =>
            mapped({
              resolution: sightedSymptomOf({ ...request, name: form.symptom }),
              to: (symptom): FormSight => ({ form: form.form, symptom }),
            }),
          ),
        ),
        to: (forms): ClauseSight => ({ kind: "symptom-by-form", forms }),
      });
    case "method":
      return methodSightOf({ ...request, sight });
    case "outside-the-cases":
      return resolved({ kind: "outside-the-cases" });
  }
};

const clauseOf = (
  request: Sighting & { readonly wire: CatalogueFile["clauses"][number] },
): Resolution<CataloguedClause> =>
  mapped({
    resolution: sightOf({ ...request, sight: request.wire.sight }),
    to: (sight) => ({ clause: request.wire.clause, sight }),
  });

const sightedSymptomsOf = (request: { readonly sight: ClauseSight }): readonly SymptomAddress[] => {
  switch (request.sight.kind) {
    case "one-symptom":
      return [request.sight.symptom];
    case "symptom-by-form":
      return request.sight.forms.map((form) => form.symptom);
    case "method":
    case "outside-the-cases":
      return [];
  }
};

const sightedNamesOf = (request: { readonly clause: CataloguedClause }): readonly string[] => [
  ...new Set(sightedSymptomsOf({ sight: request.clause.sight }).map((symptom) => symptom.name)),
];

type Checking = {
  readonly symptoms: readonly Symptom[];
  readonly clauses: readonly CataloguedClause[];
};

const checkedClauseOf = (
  request: Checking & { readonly address: ClauseAddress },
): Resolution<CataloguedClause> => {
  const clause = request.clauses.find(
    (candidate) =>
      compareClauseAddresses({ left: candidate.clause, right: request.address }) === "same",
  );
  return clause === undefined
    ? {
        outcome: "failed",
        error: [
          notHeldRefusal({
            listing: "checks",
            name: clauseAddressText({ address: request.address }),
          }),
        ],
      }
    : resolved(clause);
};

const createCheckPage = (request: {
  readonly symptom: SymptomAddress;
  readonly name: string;
}): string => `${request.symptom.name}/${request.name}${ITEM_PAGE_EXTENSION}`;

const mapCheckFormsFaultToText = (request: {
  readonly fault: CheckFormsFault;
  readonly check: string;
}): string =>
  request.fault.kind === "form-without-a-fix"
    ? `${request.check} has no fix for its form ${request.fault.form}`
    : `${request.check} has a fix for ${request.fault.form}, which none of its pieces reports`;

const createCheckContent = (request: {
  readonly wire: CheckWire;
  readonly symptom: SymptomAddress;
}): Resolution<CheckContent> => {
  const forms = createCheckForms({
    forms: request.wire.forms ?? [],
    fixes: request.wire.fixes ?? {},
  });
  const check = mapCheckToAddressText({
    check: { name: request.wire.name, symptom: request.symptom },
  });
  return forms.outcome === "failed"
    ? {
        outcome: "failed",
        error: forms.error.map((fault) => mapCheckFormsFaultToText({ fault, check })),
      }
    : resolved({
        name: request.wire.name,
        symptom: request.symptom,
        page: createCheckPage({ symptom: request.symptom, name: request.wire.name }),
        forms: forms.value,
        findingSpecifics: request.wire.findingSpecifics ?? [],
      });
};

const createSightedCheck = (request: {
  readonly wire: CheckWire;
  readonly symptom: SymptomAddress;
  readonly clause: CataloguedClause;
}): Resolution<CheckContent> =>
  sightedNamesOf({ clause: request.clause }).includes(request.symptom.name)
    ? createCheckContent(request)
    : {
        outcome: "failed",
        error: [
          `checks names ${mapCheckToAddressText({ check: { name: request.wire.name, symptom: request.symptom } })} on ${clauseAddressText({ address: request.clause.clause })}, which does not see ${request.symptom.name}`,
        ],
      };

const mapCheckWireToContent = (
  request: Checking & { readonly wire: CheckWire },
): Resolution<CheckContent> => {
  const { wire } = request;
  const symptom = mapped({
    resolution: heldEntryNamed({
      listing: "checks",
      entries: request.symptoms,
      name: wire.symptom,
    }),
    to: (held) => mapSymptomToAddress({ symptom: held }),
  });
  if (wire.clause === undefined) {
    return symptom.outcome === "failed"
      ? symptom
      : createCheckContent({ wire, symptom: symptom.value });
  }
  const clause = checkedClauseOf({ ...request, address: wire.clause });
  return symptom.outcome === "failed" || clause.outcome === "failed"
    ? { outcome: "failed", error: [...faultsOf(symptom), ...faultsOf(clause)] }
    : createSightedCheck({ wire, symptom: symptom.value, clause: clause.value });
};

const listClauseWires = (request: {
  readonly clause: CataloguedClause;
  readonly wires: readonly CheckWire[];
}): readonly CheckWire[] =>
  request.wires.filter(
    (wire) =>
      wire.clause !== undefined &&
      compareClauseAddresses({ left: wire.clause, right: request.clause.clause }) === "same",
  );

const listUncheckedSightings = (request: {
  readonly clause: CataloguedClause;
  readonly wires: readonly CheckWire[];
}): readonly string[] => {
  const checked = listClauseWires(request);
  return checked.length === 0
    ? []
    : sightedNamesOf(request)
        .filter((name) => !checked.some((wire) => wire.symptom === name))
        .map(
          (name) =>
            `${clauseAddressText({ address: request.clause.clause })} sees ${name}, which no check names`,
        );
};

const mapSightToSeenNames = (request: { readonly sight: ClauseSight }): readonly string[] => {
  switch (request.sight.kind) {
    case "one-symptom":
      return [request.sight.symptom.name];
    case "symptom-by-form":
      return request.sight.forms.map((form) => form.symptom.name);
    case "method":
      return request.sight.outcomeSeenBy.map((symptom) => symptom.name);
    case "outside-the-cases":
      return [];
  }
};

const listReviewOnlyChecks = (request: {
  readonly clauses: readonly CataloguedClause[];
  readonly wires: readonly CheckWire[];
}): readonly CheckAddressText[] =>
  request.clauses.flatMap((clause) =>
    listClauseWires({ clause, wires: request.wires }).length === 0
      ? mapSightToSeenNames({ sight: clause.sight }).map((symptom) =>
          mapCheckToAddressText({
            check: { name: clause.clause.clause, symptom: { name: symptom } },
          }),
        )
      : [],
  );

const resolveChecks = (
  request: Checking & { readonly wires: readonly CheckWire[] },
): Resolution<readonly CheckContent[]> =>
  allResolved(request.wires.map((wire) => mapCheckWireToContent({ ...request, wire })));

const mapExampleFaultToText = (request: { readonly fault: ExampleFault }): string => {
  const { fault } = request;
  switch (fault.kind) {
    case "check-unheld":
      return `the example ${fault.example} of ${fault.recipe} answers ${fault.check}, which the catalogue does not hold`;
    case "recipe-not-indicated":
      return `the example ${fault.example} of ${fault.recipe} answers ${fault.check}, but ${fault.recipe} serves ${fault.serves.join(", ")}, none of which ${fault.symptom} indicates`;
  }
};

const mapRecipeFaultToText = (request: { readonly fault: RecipeFault }): string => {
  const { symptom, recipe, serves } = request.fault;
  return `${symptom} lists the recipe ${recipe}, but ${recipe} serves ${serves.join(", ")}, none of which ${symptom} indicates`;
};

const listServingRecipes = (request: {
  readonly file: CatalogueFile;
  readonly pointable: Pointable;
}): readonly ServingRecipe[] =>
  request.file.recipes.flatMap((wire) => {
    const serves = resolveServes({ wire, pointable: request.pointable });
    return serves.outcome === "failed" ? [] : [{ name: wire.name, serves: serves.value }];
  });

const listRecipeFaults = (request: {
  readonly file: CatalogueFile;
  readonly pointable: Pointable;
  readonly symptoms: readonly Symptom[];
}): readonly string[] => {
  const serving = listServingRecipes(request);
  return request.symptoms.flatMap((symptom) => {
    const listed = symptom.recipes.map(({ name }) => name);
    const recipes = serving.filter(({ name }) => listed.includes(name));
    return findRecipeFaults({
      symptom: mapSymptomToAddress({ symptom }),
      points: mapSymptomToPoints({ symptom }),
      recipes,
    }).map((fault) => mapRecipeFaultToText({ fault }));
  });
};

const listBindingFaults = (request: {
  readonly symptoms: readonly Pick<Symptom, "ruleSet" | "name" | "correctUses">[];
  readonly content: Pick<RuleContent, "checksOfSymptom">;
}): readonly string[] =>
  request.symptoms.flatMap((symptom) =>
    listUnreportedBindings({
      symptom: { ruleSet: symptom.ruleSet, name: symptom.name },
      correctUses: symptom.correctUses,
      content: request.content,
    }).map((fault) => mapBindingFaultToText({ fault })),
  );

const listExampleFaults = (request: {
  readonly file: CatalogueFile;
  readonly ruleSet: RuleSetIdentity;
  readonly pointable: Pointable;
  readonly content: Pick<RuleContent, "check" | "pointsOfSymptom">;
}): readonly string[] => {
  const { content, pointable, ruleSet } = request;
  return request.file.recipes.flatMap((wire) => {
    const serves = resolveServes({ wire, pointable });
    return serves.outcome === "failed"
      ? serves.error
      : findExampleFaults({
          recipe: { ruleSet, name: wire.name },
          examples: recipeOf({ wire, ruleSet }).examples ?? [],
          serves: serves.value,
          content,
        }).map((fault) => mapExampleFaultToText({ fault }));
  });
};

const createCatalogue = (request: {
  readonly file: CatalogueFile;
  readonly ruleSet: RuleSetIdentity;
  readonly inheritedRecordKinds: readonly RecordKind[];
}): Resolution<CatalogueContent> => {
  const definitions = createDefinitions(request);
  if (definitions.outcome === "failed") {
    return definitions;
  }
  const symptoms = allResolved(
    request.file.symptoms.map((wire) =>
      symptomOf({ wire, definitions: definitions.value, ruleSet: request.ruleSet }),
    ),
  );
  if (symptoms.outcome === "failed") {
    return symptoms;
  }
  const sighting: Sighting = { symptoms: symptoms.value, recipes: definitions.value.recipes };
  const clauses = allResolved(request.file.clauses.map((wire) => clauseOf({ ...sighting, wire })));
  if (clauses.outcome === "failed") {
    return clauses;
  }
  const checks = resolveChecks({
    symptoms: symptoms.value,
    clauses: clauses.value,
    wires: request.file.checks,
  });
  if (checks.outcome === "failed") {
    return checks;
  }
  const catalogue: CatalogueContent = {
    ...definitions.value,
    symptoms: symptoms.value,
    checks: checks.value,
    reviewOnlyChecks: listReviewOnlyChecks({ clauses: clauses.value, wires: request.file.checks }),
    namedBans: request.file.namedBans.map(namedBanOf),
  };
  const content = createRuleContent({ catalogues: [{ ruleSet: request.ruleSet, catalogue }] });
  const unchecked = clauses.value.flatMap((clause) =>
    listUncheckedSightings({ clause, wires: request.file.checks }),
  );
  if (unchecked.length > 0) {
    return { outcome: "failed", error: unchecked };
  }
  const chain = { ...request, pointable: definitions.value, symptoms: symptoms.value, content };
  const chainFaults = [
    ...listBindingFaults(chain),
    ...listRecipeFaults(chain),
    ...listExampleFaults(chain),
  ];
  return chainFaults.length > 0 ? { outcome: "failed", error: chainFaults } : resolved(catalogue);
};

const repeatsIn = (request: {
  readonly listing: string;
  readonly names: readonly string[];
}): readonly string[] =>
  request.names
    .filter((name, index) => request.names.indexOf(name) !== index)
    .map((name) => `${request.listing} holds ${name} more than once`);

const formSectionRepeatsOf = (request: { readonly file: CatalogueFile }): readonly string[] =>
  request.file.clauses.flatMap(({ clause, sight }) =>
    sight.kind === "symptom-by-form"
      ? repeatsIn({
          listing: `the forms of ${clauseAddressText({ address: clause })}`,
          names: sight.forms.map((form) => form.form),
        })
      : [],
  );

const listExampleRepeats = (request: { readonly file: CatalogueFile }): readonly string[] =>
  request.file.recipes.flatMap(({ name, examples }) =>
    repeatsIn({
      listing: `the examples of ${name}`,
      names: (examples ?? []).map((example) => example.name),
    }),
  );

const indicatedCaseRepeatsOf = (request: { readonly file: CatalogueFile }): readonly string[] =>
  request.file.symptoms.flatMap((symptom) =>
    repeatsIn({
      listing: `the cases of ${symptom.name}`,
      names: symptom.mayIndicate.map((indication) =>
        indication.situation === undefined
          ? indication.case
          : `${indication.case}: ${indication.situation}`,
      ),
    }),
  );

const mapFileToCheckedClauseRepeats = (request: {
  readonly file: CatalogueFile;
}): readonly string[] =>
  [...new Set(request.file.checks.map((check) => check.symptom))].flatMap((symptom) =>
    repeatsIn({
      listing: `the checks of ${symptom}`,
      names: request.file.checks
        .filter((check) => check.symptom === symptom)
        .map((check) =>
          check.clause === undefined
            ? mapCheckToAddressText({
                check: { name: check.name, symptom: { name: check.symptom } },
              })
            : clauseAddressText({ address: check.clause }),
        ),
    }),
  );

const mapFileToRepeatedNames = (request: { readonly file: CatalogueFile }): readonly string[] => [
  ...repeatsIn({
    listing: "principles",
    names: request.file.principles.map((principle) => principle.name),
  }),
  ...repeatsIn({ listing: "rules", names: request.file.rules.map((rule) => rule.name) }),
  ...repeatsIn({ listing: "cases", names: request.file.cases.map((entry) => entry.name) }),
  ...repeatsIn({ listing: "recipes", names: request.file.recipes.map((recipe) => recipe.name) }),
  ...repeatsIn({
    listing: "recordKinds",
    names: request.file.recordKinds.map((kind) => kind.name),
  }),
  ...repeatsIn({
    listing: "symptoms",
    names: request.file.symptoms.map((symptom) => symptom.name),
  }),
  ...repeatsIn({
    listing: "clauses",
    names: request.file.clauses.map(({ clause }) => clauseAddressText({ address: clause })),
  }),
  ...repeatsIn({
    listing: "checks",
    names: request.file.checks.map((check) =>
      mapCheckToAddressText({ check: { name: check.name, symptom: { name: check.symptom } } }),
    ),
  }),
  ...repeatsIn({
    listing: "the forms of checks",
    names: request.file.checks.flatMap((check) => check.forms ?? []),
  }),
  ...repeatsIn({
    listing: "the fixes of checks",
    names: request.file.checks.flatMap((check) => Object.values(check.fixes ?? {})),
  }),
  ...mapFileToCheckedClauseRepeats(request),
  ...formSectionRepeatsOf(request),
  ...listExampleRepeats(request),
  ...indicatedCaseRepeatsOf(request),
];

const checkedCatalogueFileSchema = catalogueFileSchema.superRefine((file, context) => {
  mapFileToRepeatedNames({ file }).forEach((message) => {
    context.addIssue({ code: "custom", message });
  });
});

const refusalText = (request: { readonly faults: readonly string[] }): string =>
  request.faults.map((fault) => `✖ ${fault}`).join("\n");

export const mapCatalogueFileToContent = (request: {
  readonly file: CatalogueFile;
  readonly ruleSet: RuleSetIdentity;
  readonly inheritedRecordKinds: readonly RecordKind[];
}): Result<CatalogueContent, UnconvertedText> => {
  const repeats = mapFileToRepeatedNames({ file: request.file });
  if (repeats.length > 0) {
    return {
      outcome: "failed",
      error: { kind: "unconverted", text: refusalText({ faults: repeats }) },
    };
  }
  const catalogue = createCatalogue(request);
  return catalogue.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "unconverted", text: refusalText({ faults: catalogue.error }) },
      }
    : catalogue;
};

export const catalogueContentOf = (request: {
  readonly document: unknown;
  readonly ruleSet: RuleSetIdentity;
}): Result<CatalogueContent, string> => {
  const parsed = checkedCatalogueFileSchema.safeParse(request.document);
  if (!parsed.success) {
    return { outcome: "failed", error: z.prettifyError(parsed.error) };
  }
  const catalogue = createCatalogue({
    file: parsed.data,
    ruleSet: request.ruleSet,
    inheritedRecordKinds: [],
  });
  return catalogue.outcome === "failed"
    ? { outcome: "failed", error: refusalText({ faults: catalogue.error }) }
    : catalogue;
};
