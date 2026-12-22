import { z } from "zod";

import type {
  CaseItem,
  CheckItem,
  ExampleItem,
  RecipeItem,
  RecordKindItem,
  SymptomItem,
  TermItem,
} from "../../../domain/language-layer/authored-item-types.ts";
import {
  type PrincipleItem,
  REVIEW_LENSES,
  type RuleItem,
} from "../../../domain/language-layer/lensed-item-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { DeepReadonly, Equal } from "../../engines/protocol/runner-module/type-equality.ts";
import {
  caseWireSchema,
  catalogueFileSchema,
  checkWireSchema,
  recipeExampleWireSchema,
  recordKindWireSchema,
  symptomWireSchema,
} from "../symptom-catalogues/symptom-catalogue-wire.ts";
import type { ItemKind } from "./item-identity.ts";

const OMITTED_NAME_AND_TITLE = { name: true, title: true } as const;

const reviewLensSchema = z.enum(REVIEW_LENSES);

const reviewLensesSchema = z.array(reviewLensSchema).min(1).optional();

const principleFactsSchema = catalogueFileSchema.shape.principles.element
  .omit(OMITTED_NAME_AND_TITLE)
  .extend({ lenses: reviewLensesSchema });

const ruleFactsSchema = catalogueFileSchema.shape.rules.element
  .omit(OMITTED_NAME_AND_TITLE)
  .extend({ namedBans: z.array(z.string().min(1)).min(1).optional(), lenses: reviewLensesSchema });

const caseFactsSchema = caseWireSchema.omit(OMITTED_NAME_AND_TITLE);

const recipeFactsSchema = catalogueFileSchema.shape.recipes.element.omit({
  ...OMITTED_NAME_AND_TITLE,
  examples: true,
});

const exampleFactsSchema = recipeExampleWireSchema.omit(OMITTED_NAME_AND_TITLE);

const recordKindFactsSchema = recordKindWireSchema.omit({
  ...OMITTED_NAME_AND_TITLE,
  todaysFormat: true,
});

const symptomFactsSchema = symptomWireSchema.omit(OMITTED_NAME_AND_TITLE);

const checkFactsSchema = checkWireSchema.omit({
  symptom: true,
  name: true,
  clause: true,
  forms: true,
});

const termWordSchema = z.string().regex(/^[A-Z][a-z]+$/);

const termFactsSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("name-ending"),
    word: termWordSchema,
    notEndingIn: z
      .array(z.string().regex(/^[A-Z][A-Za-z]*$/))
      .min(1)
      .optional(),
  }),
  z.strictObject({
    kind: z.literal("plain-word"),
    word: termWordSchema,
  }),
]);

export const isPrincipleItemSchemaEqual: Equal<
  DeepReadonly<z.input<typeof principleFactsSchema>>,
  PrincipleItem
> = true;

export const isRuleItemSchemaEqual: Equal<
  DeepReadonly<z.input<typeof ruleFactsSchema>>,
  RuleItem
> = true;

export const isCaseItemSchemaEqual: Equal<
  DeepReadonly<z.input<typeof caseFactsSchema>>,
  CaseItem
> = true;

export const isRecipeItemSchemaEqual: Equal<
  DeepReadonly<z.input<typeof recipeFactsSchema>>,
  Omit<RecipeItem, "examples">
> = true;

export const isExampleItemSchemaEqual: Equal<
  DeepReadonly<z.input<typeof exampleFactsSchema>>,
  ExampleItem
> = true;

export const isRecordKindItemSchemaEqual: Equal<
  DeepReadonly<z.input<typeof recordKindFactsSchema>>,
  RecordKindItem
> = true;

export const isSymptomItemSchemaEqual: Equal<
  DeepReadonly<z.input<typeof symptomFactsSchema>>,
  SymptomItem
> = true;

export const isCheckItemSchemaEqual: Equal<
  DeepReadonly<z.input<typeof checkFactsSchema>>,
  CheckItem
> = true;

export const isTermItemSchemaEqual: Equal<
  DeepReadonly<z.input<typeof termFactsSchema>>,
  TermItem
> = true;

export type ItemFacts =
  | { readonly kind: "principle"; readonly facts: z.output<typeof principleFactsSchema> }
  | { readonly kind: "rule"; readonly facts: z.output<typeof ruleFactsSchema> }
  | { readonly kind: "case"; readonly facts: z.output<typeof caseFactsSchema> }
  | { readonly kind: "recipe"; readonly facts: z.output<typeof recipeFactsSchema> }
  | { readonly kind: "example"; readonly facts: z.output<typeof exampleFactsSchema> }
  | { readonly kind: "record-kind"; readonly facts: z.output<typeof recordKindFactsSchema> }
  | { readonly kind: "symptom"; readonly facts: z.output<typeof symptomFactsSchema> }
  | { readonly kind: "check"; readonly facts: z.output<typeof checkFactsSchema> }
  | { readonly kind: "term"; readonly facts: z.output<typeof termFactsSchema> };

const itemOf = <Facts>(request: {
  readonly result: z.ZodSafeParseResult<Facts>;
  readonly toItem: (facts: Facts) => ItemFacts;
}): Result<ItemFacts, string> =>
  request.result.success
    ? { outcome: "ok", value: request.toItem(request.result.data) }
    : { outcome: "failed", error: z.prettifyError(request.result.error) };

export const createItemFacts = (request: {
  readonly kind: ItemKind;
  readonly facts: unknown;
}): Result<ItemFacts, string> => {
  const { facts } = request;
  switch (request.kind) {
    case "principle":
      return itemOf({
        result: principleFactsSchema.safeParse(facts),
        toItem: (parsed) => ({ kind: "principle", facts: parsed }),
      });
    case "rule":
      return itemOf({
        result: ruleFactsSchema.safeParse(facts),
        toItem: (parsed) => ({ kind: "rule", facts: parsed }),
      });
    case "case":
      return itemOf({
        result: caseFactsSchema.safeParse(facts),
        toItem: (parsed) => ({ kind: "case", facts: parsed }),
      });
    case "recipe":
      return itemOf({
        result: recipeFactsSchema.safeParse(facts),
        toItem: (parsed) => ({ kind: "recipe", facts: parsed }),
      });
    case "example":
      return itemOf({
        result: exampleFactsSchema.safeParse(facts),
        toItem: (parsed) => ({ kind: "example", facts: parsed }),
      });
    case "record-kind":
      return itemOf({
        result: recordKindFactsSchema.safeParse(facts),
        toItem: (parsed) => ({ kind: "record-kind", facts: parsed }),
      });
    case "symptom":
      return itemOf({
        result: symptomFactsSchema.safeParse(facts),
        toItem: (parsed) => ({ kind: "symptom", facts: parsed }),
      });
    case "check":
      return itemOf({
        result: checkFactsSchema.safeParse(facts),
        toItem: (parsed) => ({ kind: "check", facts: parsed }),
      });
    case "term":
      return itemOf({
        result: termFactsSchema.safeParse(facts),
        toItem: (parsed) => ({ kind: "term", facts: parsed }),
      });
  }
};
