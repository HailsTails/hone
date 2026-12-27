import { z } from "zod";

import type {
  CaseItem,
  CheckItem,
  ExampleItem,
  RecipeItem,
  RecordKindItem,
  SymptomItem,
} from "../../../domain/language-layer/authored-item-types.ts";
import {
  type PrincipleItem,
  REVIEW_LENSES,
  type RuleItem,
} from "../../../domain/language-layer/lensed-item-types.ts";
import type { FieldRefused } from "../../../domain/report/field-refused.ts";
import type { Result } from "../../../domain/result.ts";
import type { DeepReadonly, Equal } from "../../engines/protocol/runner-module/type-equality.ts";
import { readDocumentFields } from "../document-fields.ts";
import {
  caseWireSchema,
  catalogueFileSchema,
  checkWireSchema,
  recipeExampleWireSchema,
  recordKindWireSchema,
  symptomWireSchema,
} from "../symptom-catalogues/symptom-catalogue-wire.ts";
import type { ItemPlace } from "./item-identity.ts";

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

export type ItemFacts =
  | { readonly kind: "principle"; readonly facts: z.output<typeof principleFactsSchema> }
  | { readonly kind: "rule"; readonly facts: z.output<typeof ruleFactsSchema> }
  | { readonly kind: "case"; readonly facts: z.output<typeof caseFactsSchema> }
  | { readonly kind: "recipe"; readonly facts: z.output<typeof recipeFactsSchema> }
  | {
      readonly kind: "example";
      readonly within: string;
      readonly facts: z.output<typeof exampleFactsSchema>;
    }
  | { readonly kind: "record-kind"; readonly facts: z.output<typeof recordKindFactsSchema> }
  | { readonly kind: "symptom"; readonly facts: z.output<typeof symptomFactsSchema> }
  | {
      readonly kind: "check";
      readonly within: string;
      readonly facts: z.output<typeof checkFactsSchema>;
    };

const readFactsOfKind = <Schema extends z.ZodType>(request: {
  readonly schema: Schema;
  readonly facts: unknown;
  readonly toItem: (facts: z.output<Schema>) => ItemFacts;
}): Result<ItemFacts, readonly FieldRefused[]> => {
  const fields = readDocumentFields({ schema: request.schema, document: request.facts });
  return fields.outcome === "failed"
    ? fields
    : { outcome: "ok", value: request.toItem(fields.value) };
};

export const readItemFacts = (request: {
  readonly place: ItemPlace;
  readonly facts: unknown;
}): Result<ItemFacts, readonly FieldRefused[]> => {
  const { facts, place } = request;
  switch (place.kind) {
    case "principle":
      return readFactsOfKind({
        schema: principleFactsSchema,
        facts,
        toItem: (parsed) => ({ kind: "principle", facts: parsed }),
      });
    case "rule":
      return readFactsOfKind({
        schema: ruleFactsSchema,
        facts,
        toItem: (parsed) => ({ kind: "rule", facts: parsed }),
      });
    case "case":
      return readFactsOfKind({
        schema: caseFactsSchema,
        facts,
        toItem: (parsed) => ({ kind: "case", facts: parsed }),
      });
    case "recipe":
      return readFactsOfKind({
        schema: recipeFactsSchema,
        facts,
        toItem: (parsed) => ({ kind: "recipe", facts: parsed }),
      });
    case "example":
      return readFactsOfKind({
        schema: exampleFactsSchema,
        facts,
        toItem: (parsed) => ({ kind: "example", within: place.within, facts: parsed }),
      });
    case "record-kind":
      return readFactsOfKind({
        schema: recordKindFactsSchema,
        facts,
        toItem: (parsed) => ({ kind: "record-kind", facts: parsed }),
      });
    case "symptom":
      return readFactsOfKind({
        schema: symptomFactsSchema,
        facts,
        toItem: (parsed) => ({ kind: "symptom", facts: parsed }),
      });
    case "check":
      return readFactsOfKind({
        schema: checkFactsSchema,
        facts,
        toItem: (parsed) => ({ kind: "check", within: place.within, facts: parsed }),
      });
  }
};
