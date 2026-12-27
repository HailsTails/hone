import type { FieldRefused } from "../../../domain/json-values/field-refused.ts";
import type { Result } from "../../../domain/result.ts";
import type { ItemFileRefusal, ItemFiles } from "./item-identity.ts";
import type { ItemTexts } from "./item-text.ts";
import type { FactsText } from "./placed-item.ts";

export type ExampleTexts = ItemTexts & { readonly name: string };

export type SplitRecipe = {
  readonly recipe: ItemTexts;
  readonly examples: readonly ExampleTexts[];
};

export type MapRecipeToSplit = (recipe: ItemTexts) => Result<SplitRecipe, readonly FieldRefused[]>;

export type FoundItem = {
  readonly files: ItemFiles;
  readonly page: string;
  readonly facts: FactsText;
  readonly source: string;
};

const createExampleFound = (request: {
  readonly files: ItemFiles;
  readonly example: ExampleTexts;
}): FoundItem => {
  const { example, files } = request;
  return {
    files: {
      ...files,
      identity: { kind: "example", name: example.name, within: files.identity.name },
    },
    page: example.page,
    facts: { file: "present", text: example.facts },
    source: `${files.page}#${example.name}`,
  };
};

export const mapTextsToFoundItems = (request: {
  readonly files: ItemFiles;
  readonly page: string;
  readonly facts: FactsText;
  readonly mapRecipeToSplit: MapRecipeToSplit;
}): Result<readonly FoundItem[], ItemFileRefusal> => {
  const { facts, files, page } = request;
  if (files.identity.kind !== "recipe" || facts.file === "absent") {
    return { outcome: "ok", value: [{ files, page, facts, source: files.page }] };
  }
  const split = request.mapRecipeToSplit({ page, facts: facts.text });
  if (split.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        path: files.facts,
        detail: { kind: "item", fault: { kind: "facts-refused", fields: split.error } },
      },
    };
  }
  const { examples, recipe } = split.value;
  return {
    outcome: "ok",
    value: [
      {
        files,
        page: recipe.page,
        facts: { file: "present", text: recipe.facts },
        source: files.page,
      },
      ...examples.map((example) => createExampleFound({ files, example })),
    ],
  };
};
