import { z } from "zod";

import {
  RECORD_KIND_NAMES,
  type RecordKindName,
  SEEN_BY_KINDS,
  STANDINGS,
} from "../../../domain/language-layer/authored-item-types.ts";
import {
  listDivergentBindings,
  listUnreportedBindings,
} from "../../../domain/language-layer/binding-invariants.ts";
import { findCaseNameFaults } from "../../../domain/language-layer/case-name.ts";
import {
  type CatalogueFault,
  type CatalogueListing,
  findNamesListedTwice,
  listRepeats,
  type RepeatFault,
} from "../../../domain/language-layer/catalogue-fault.ts";
import { CATALOGUE_NAME } from "../../../domain/language-layer/catalogue-name.ts";
import {
  type CheckAddressText,
  mapTextToCheckNames,
  mapCheckToAddressText,
} from "../../../domain/language-layer/check-address-text.ts";
import { createCheckForms } from "../../../domain/language-layer/check-forms.ts";
import {
  createUnowedPointFault,
  findOwedPoint,
  type OwedPoint,
} from "../../../domain/language-layer/owed-points.ts";
import { findExampleFaults } from "../../../domain/language-layer/recipe-examples.ts";
import {
  findRecipeFaults,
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
import type { TextForm } from "../../../domain/report/field-refused.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { RuleSetIdentity } from "../../../domain/rule-set/rule-set-identity-types.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import {
  clauseAddressText,
  compareClauseAddresses,
} from "../../../domain/rule-set/upgrade/clause-address.ts";
import { clauseAddressSchema } from "../../upgrade/discipline-exceptions-folder/clause-address.ts";
import { createReadTextSchema } from "../text-form-schema.ts";

export const SUPPORTED_VERSION = 1;

export const catalogueNameSchema = z.stringFormat<TextForm>(
  "catalogue-name",
  new RegExp(`^${CATALOGUE_NAME}$`),
);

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

export const checkNamesSchema = createReadTextSchema({
  form: "check-address",
  readText: (text) => mapTextToCheckNames({ text }),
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

type Resolution<Value> = Result<Value, readonly CatalogueFault[]>;

const resolved = <Value>(found: Value): Resolution<Value> => ({ outcome: "ok", value: found });

const mapResolutionToFaults = <Value>(resolution: Resolution<Value>): readonly CatalogueFault[] =>
  resolution.outcome === "failed" ? resolution.error : [];

const combineResolutions = <Value>(
  resolutions: readonly Resolution<Value>[],
): Resolution<readonly Value[]> => {
  const faults = resolutions.flatMap(mapResolutionToFaults);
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

const findHeldEntry = <Entry extends { readonly name: string }>(request: {
  readonly listing: CatalogueListing;
  readonly entries: readonly Entry[];
  readonly name: string;
}): Resolution<Entry> => {
  const { listing, name } = request;
  const entry = request.entries.find((candidate) => candidate.name === name);
  return entry === undefined
    ? { outcome: "failed", error: [{ kind: "name-unheld", listing, name }] }
    : resolved(entry);
};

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
    resolution: findHeldEntry({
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

const mapWireToPointed = (request: {
  readonly listing: CatalogueListing;
  readonly point: PointedWire;
  readonly pointable: Pointable;
}): Resolution<Pointed> =>
  "rule" in request.point
    ? mapped({
        resolution: findHeldEntry({
          listing: request.listing,
          entries: request.pointable.rules,
          name: request.point.rule,
        }),
        to: (rule): Pointed => ({ kind: "rule", rule }),
      })
    : mapped({
        resolution: findHeldEntry({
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
  combineResolutions(
    request.wire.serves.map((point) =>
      mapWireToPointed({ listing: "recipes", point, pointable: request.pointable }),
    ),
  );

const createCase = (request: {
  readonly wire: CaseWire;
  readonly ruleSet: RuleSetIdentity;
  readonly pointable: Pointable;
}): Resolution<Case> => {
  const owes = combineResolutions(
    request.wire.owes.map((point) =>
      mapWireToPointed({ listing: "cases", point, pointable: request.pointable }),
    ),
  );
  const nameFaults = findCaseNameFaults(request.wire);
  return owes.outcome === "failed" || nameFaults.length > 0
    ? { outcome: "failed", error: [...nameFaults, ...mapResolutionToFaults(owes)] }
    : resolved({
        ruleSet: request.ruleSet,
        name: request.wire.name,
        title: request.wire.title,
        standing: request.wire.standing,
        owes: owes.value,
      });
};

const REQUIRED_RECORD_KINDS: readonly RecordKindName[] = ["debt", "authorised-location"];

const findMissingRecordKinds = (request: {
  readonly recordKinds: readonly RecordKind[];
}): readonly CatalogueFault[] =>
  REQUIRED_RECORD_KINDS.filter(
    (name) => !request.recordKinds.some((kind) => kind.name === name),
  ).map((recordKind) => ({ kind: "record-kind-missing", recordKind }));

const createPointable = (request: {
  readonly file: CatalogueFile;
  readonly ruleSet: RuleSetIdentity;
}): Resolution<Pointable> => {
  const { ruleSet } = request;
  const principles = request.file.principles.map((wire) => createPrinciple({ wire, ruleSet }));
  return mapped({
    resolution: combineResolutions(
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
  const cases = combineResolutions(
    request.file.cases.map((wire) =>
      createCase({ wire, ruleSet: request.ruleSet, pointable: pointable.value }),
    ),
  );
  const recordKindFaults = findMissingRecordKinds({ recordKinds });
  const served = combineResolutions(
    request.file.recipes.map((wire) => resolveServes({ wire, pointable: pointable.value })),
  );
  return cases.outcome === "failed" || recordKindFaults.length > 0 || served.outcome === "failed"
    ? {
        outcome: "failed",
        error: [
          ...mapResolutionToFaults(cases),
          ...recordKindFaults,
          ...mapResolutionToFaults(served),
        ],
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

const mapWireToIndication = (request: {
  readonly symptom: string;
  readonly indication: SymptomWire["mayIndicate"][number];
  readonly definitions: Definitions;
}): Resolution<Indication> => {
  const indicated = findHeldEntry({
    listing: "symptoms",
    entries: request.definitions.cases,
    name: request.indication.case,
  });
  if (indicated.outcome === "failed") {
    return indicated;
  }
  return mapped({
    resolution: combineResolutions(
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
    resolution: findHeldEntry({
      listing: "symptoms",
      entries: request.definitions.recordKinds,
      name: request.use.kind,
    }),
    to: (kind) => mapWireToCorrectUse({ use: request.use, kind }),
  });

const mapWireToSymptom = (request: {
  readonly wire: SymptomWire;
  readonly definitions: Definitions;
  readonly ruleSet: RuleSetIdentity;
}): Resolution<Symptom> => {
  const { wire, definitions } = request;
  const mayIndicate = combineResolutions(
    wire.mayIndicate.map((indication) =>
      mapWireToIndication({ symptom: wire.name, indication, definitions }),
    ),
  );
  const recipes = combineResolutions(
    wire.recipes.map((name) =>
      findHeldEntry({ listing: "symptoms", entries: definitions.recipes, name }),
    ),
  );
  const correctUses = combineResolutions(
    wire.correctUses.map((use) => resolveCorrectUse({ use, definitions })),
  );
  if (
    mayIndicate.outcome === "failed" ||
    recipes.outcome === "failed" ||
    correctUses.outcome === "failed"
  ) {
    return {
      outcome: "failed",
      error: [
        ...mapResolutionToFaults(mayIndicate),
        ...mapResolutionToFaults(recipes),
        ...mapResolutionToFaults(correctUses),
      ],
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
  return divergent.length > 0 ? { outcome: "failed", error: divergent } : resolved(symptom);
};

type Sighting = { readonly symptoms: readonly Symptom[]; readonly recipes: readonly Recipe[] };

const findSightedSymptom = (
  request: Sighting & { readonly name: string },
): Resolution<SymptomAddress> =>
  mapped({
    resolution: findHeldEntry({
      listing: "clauses",
      entries: request.symptoms,
      name: request.name,
    }),
    to: (symptom) => mapSymptomToAddress({ symptom }),
  });

const mapWireToMethodSight = (
  request: Sighting & { readonly sight: Extract<SightWire, { readonly kind: "method" }> },
): Resolution<ClauseSight> => {
  const recipe = findHeldEntry({
    listing: "clauses",
    entries: request.recipes,
    name: request.sight.recipe,
  });
  const outcomeSeenBy = combineResolutions(
    request.sight.outcomeSeenBy.map((name) => findSightedSymptom({ ...request, name })),
  );
  return recipe.outcome === "failed" || outcomeSeenBy.outcome === "failed"
    ? {
        outcome: "failed",
        error: [...mapResolutionToFaults(recipe), ...mapResolutionToFaults(outcomeSeenBy)],
      }
    : resolved({ kind: "method", recipe: recipe.value, outcomeSeenBy: outcomeSeenBy.value });
};

const sightOf = (request: Sighting & { readonly sight: SightWire }): Resolution<ClauseSight> => {
  const { sight } = request;
  switch (sight.kind) {
    case "one-symptom":
      return mapped({
        resolution: findSightedSymptom({ ...request, name: sight.symptom }),
        to: (symptom): ClauseSight => ({ kind: "one-symptom", symptom }),
      });
    case "symptom-by-form":
      return mapped({
        resolution: combineResolutions(
          sight.forms.map((form) =>
            mapped({
              resolution: findSightedSymptom({ ...request, name: form.symptom }),
              to: (symptom): FormSight => ({ form: form.form, symptom }),
            }),
          ),
        ),
        to: (forms): ClauseSight => ({ kind: "symptom-by-form", forms }),
      });
    case "method":
      return mapWireToMethodSight({ ...request, sight });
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

const findCheckedClause = (
  request: Checking & { readonly address: ClauseAddress },
): Resolution<CataloguedClause> => {
  const clause = request.clauses.find(
    (candidate) =>
      compareClauseAddresses({ left: candidate.clause, right: request.address }) === "same",
  );
  return clause === undefined
    ? {
        outcome: "failed",
        error: [{ kind: "clause-unheld", clause: request.address }],
      }
    : resolved(clause);
};

const createCheckPage = (request: {
  readonly symptom: SymptomAddress;
  readonly name: string;
}): string => `${request.symptom.name}/${request.name}${ITEM_PAGE_EXTENSION}`;

const createCheckContent = (request: {
  readonly wire: CheckWire;
  readonly symptom: SymptomAddress;
}): Resolution<CheckContent> => {
  const forms = createCheckForms({
    forms: request.wire.forms ?? [],
    fixes: request.wire.fixes ?? {},
    formWithoutAFix: request.symptom.ruleSet === TOOL_RULE_SET ? "refused" : "held",
  });
  const check = mapCheckToAddressText({
    check: { name: request.wire.name, symptom: request.symptom },
  });
  return forms.outcome === "failed"
    ? {
        outcome: "failed",
        error: forms.error.map((fault) => ({ ...fault, check })),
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
          {
            kind: "check-out-of-sight",
            check: mapCheckToAddressText({
              check: { name: request.wire.name, symptom: request.symptom },
            }),
            clause: request.clause.clause,
            symptom: request.symptom.name,
          },
        ],
      };

const mapCheckWireToContent = (
  request: Checking & { readonly wire: CheckWire },
): Resolution<CheckContent> => {
  const { wire } = request;
  const symptom = mapped({
    resolution: findHeldEntry({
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
  const clause = findCheckedClause({ ...request, address: wire.clause });
  return symptom.outcome === "failed" || clause.outcome === "failed"
    ? {
        outcome: "failed",
        error: [...mapResolutionToFaults(symptom), ...mapResolutionToFaults(clause)],
      }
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
}): readonly CatalogueFault[] => {
  const checked = listClauseWires(request);
  return checked.length === 0
    ? []
    : sightedNamesOf(request)
        .filter((name) => !checked.some((wire) => wire.symptom === name))
        .map((symptom) => ({
          kind: "sighting-unchecked",
          clause: request.clause.clause,
          symptom,
        }));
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
  combineResolutions(request.wires.map((wire) => mapCheckWireToContent({ ...request, wire })));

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
}): readonly CatalogueFault[] => {
  const serving = listServingRecipes(request);
  return request.symptoms.flatMap((symptom) => {
    const listed = symptom.recipes.map(({ name }) => name);
    const recipes = serving.filter(({ name }) => listed.includes(name));
    return findRecipeFaults({
      symptom: mapSymptomToAddress({ symptom }),
      points: mapSymptomToPoints({ symptom }),
      recipes,
    });
  });
};

const listBindingFaults = (request: {
  readonly symptoms: readonly Pick<Symptom, "ruleSet" | "name" | "correctUses">[];
  readonly content: Pick<RuleContent, "checksOfSymptom">;
}): readonly CatalogueFault[] =>
  request.symptoms.flatMap((symptom) =>
    listUnreportedBindings({
      symptom: { ruleSet: symptom.ruleSet, name: symptom.name },
      correctUses: symptom.correctUses,
      content: request.content,
    }),
  );

const listExampleFaults = (request: {
  readonly file: CatalogueFile;
  readonly ruleSet: RuleSetIdentity;
  readonly pointable: Pointable;
  readonly content: Pick<RuleContent, "check" | "pointsOfSymptom">;
}): readonly CatalogueFault[] => {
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
        });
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
  const symptoms = combineResolutions(
    request.file.symptoms.map((wire) =>
      mapWireToSymptom({ wire, definitions: definitions.value, ruleSet: request.ruleSet }),
    ),
  );
  if (symptoms.outcome === "failed") {
    return symptoms;
  }
  const sighting: Sighting = { symptoms: symptoms.value, recipes: definitions.value.recipes };
  const clauses = combineResolutions(
    request.file.clauses.map((wire) => clauseOf({ ...sighting, wire })),
  );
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

const findFormsListedTwice = (request: { readonly file: CatalogueFile }): readonly RepeatFault[] =>
  request.file.clauses.flatMap(({ clause, sight }) =>
    sight.kind === "symptom-by-form"
      ? listRepeats({ entries: sight.forms, mapEntryToKey: ({ form }) => form }).map(
          ({ form }): RepeatFault => ({ kind: "form-listed-twice", clause, form }),
        )
      : [],
  );

const findFormsDeclaredTwice = (request: {
  readonly file: CatalogueFile;
}): readonly RepeatFault[] =>
  listRepeats({
    entries: request.file.checks.flatMap(({ forms }) => forms ?? []),
    mapEntryToKey: (form) => form,
  }).map((form) => ({ kind: "form-declared-twice", form }));

const findFixesDeclaredTwice = (request: {
  readonly file: CatalogueFile;
}): readonly RepeatFault[] =>
  listRepeats({
    entries: request.file.checks.flatMap(({ fixes }) => Object.values(fixes ?? {})),
    mapEntryToKey: (fix) => fix,
  }).map((fix) => ({ kind: "fix-declared-twice", fix }));

const findExamplesListedTwice = (request: {
  readonly file: CatalogueFile;
}): readonly RepeatFault[] =>
  request.file.recipes.flatMap(({ name: recipe, examples }) =>
    listRepeats({ entries: examples ?? [], mapEntryToKey: ({ name }) => name }).map(
      ({ name }): RepeatFault => ({ kind: "example-listed-twice", recipe, example: name }),
    ),
  );

const findCasesIndicatedTwice = (request: {
  readonly file: CatalogueFile;
}): readonly RepeatFault[] =>
  request.file.symptoms.flatMap(({ name: symptom, mayIndicate }) =>
    listRepeats({
      entries: mayIndicate,
      mapEntryToKey: (indication) => `${indication.case}: ${indication.situation ?? ""}`,
    }).map(({ case: indicated, situation }): RepeatFault =>
      situation === undefined
        ? { kind: "case-indicated-twice", symptom, case: indicated }
        : { kind: "situation-indicated-twice", symptom, case: indicated, situation },
    ),
  );

const findClausesCheckedTwice = (request: {
  readonly file: CatalogueFile;
}): readonly RepeatFault[] =>
  listRepeats({
    entries: request.file.checks.flatMap(({ symptom, clause }) =>
      clause === undefined ? [] : [{ symptom, clause }],
    ),
    mapEntryToKey: ({ symptom, clause }) => `${symptom} ${clauseAddressText({ address: clause })}`,
  }).map(({ symptom, clause }) => ({ kind: "clause-checked-twice", symptom, clause }));

const findClausesListedTwice = (request: {
  readonly file: CatalogueFile;
}): readonly RepeatFault[] =>
  listRepeats({
    entries: request.file.clauses,
    mapEntryToKey: ({ clause }) => clauseAddressText({ address: clause }),
  }).map(({ clause }) => ({ kind: "clause-listed-twice", clause }));

const mapEntriesToNames = (entries: readonly { readonly name: string }[]): readonly string[] =>
  entries.map(({ name }) => name);

const findRepeatFaults = (request: { readonly file: CatalogueFile }): readonly RepeatFault[] => {
  const { file } = request;
  return [
    ...findNamesListedTwice({ listing: "principles", names: mapEntriesToNames(file.principles) }),
    ...findNamesListedTwice({ listing: "rules", names: mapEntriesToNames(file.rules) }),
    ...findNamesListedTwice({ listing: "cases", names: mapEntriesToNames(file.cases) }),
    ...findNamesListedTwice({ listing: "recipes", names: mapEntriesToNames(file.recipes) }),
    ...findNamesListedTwice({ listing: "recordKinds", names: mapEntriesToNames(file.recordKinds) }),
    ...findNamesListedTwice({ listing: "symptoms", names: mapEntriesToNames(file.symptoms) }),
    ...findClausesListedTwice(request),
    ...findNamesListedTwice({
      listing: "checks",
      names: file.checks.map(({ name, symptom }) =>
        mapCheckToAddressText({ check: { name, symptom: { name: symptom } } }),
      ),
    }),
    ...findFormsDeclaredTwice(request),
    ...findFixesDeclaredTwice(request),
    ...findClausesCheckedTwice(request),
    ...findFormsListedTwice(request),
    ...findExamplesListedTwice(request),
    ...findCasesIndicatedTwice(request),
  ];
};

export const mapCatalogueFileToContent = (request: {
  readonly file: CatalogueFile;
  readonly ruleSet: RuleSetIdentity;
  readonly inheritedRecordKinds: readonly RecordKind[];
}): Resolution<CatalogueContent> => {
  const repeats = findRepeatFaults({ file: request.file });
  return repeats.length > 0 ? { outcome: "failed", error: repeats } : createCatalogue(request);
};
