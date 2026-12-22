import type { Result } from "../../../domain/result.ts";
import type { SplitRecipe } from "../../content-files/item-folders/found-item.ts";
import {
  createFactsPath,
  type ItemFileRefusal,
  type ItemFiles,
  PAGE_EXTENSION,
} from "../../content-files/item-folders/item-identity.ts";
import type { ItemTexts } from "../../content-files/item-folders/item-text.ts";
import { type ExampleStanding, type ItemFile, mapExampleToStanding } from "./example-standing.ts";
import { mapExamplePageToLinked, mapRecipePageToLinked } from "./moved-links.ts";
import { mapPageToUnmatched, mapRecipeToSplit } from "./split-recipe.ts";

export type FactsPlace = "beside-the-page" | "in-the-page";

export const createItemFiles = (request: {
  readonly page: string;
  readonly texts: ItemTexts;
  readonly factsPlace: FactsPlace;
}): readonly ItemFile[] => {
  const page = { path: request.page, text: request.texts.page };
  const facts = { path: createFactsPath({ page: request.page }), text: request.texts.facts };
  return request.factsPlace === "in-the-page" ? [facts, page] : [page, facts];
};

export const createRecipeFolder = (request: { readonly recipePage: string }): string =>
  `${request.recipePage.slice(0, -PAGE_EXTENSION.length)}/`;

const createExamplePath = (request: {
  readonly recipePage: string;
  readonly example: string;
}): string => `${createRecipeFolder(request)}${request.example}${PAGE_EXTENSION}`;

const findRepeated = (request: { readonly names: readonly string[] }): string | undefined =>
  request.names.find((name, at) => request.names.indexOf(name) !== at);

type PlacedExample = {
  readonly name: string;
  readonly page: string;
  readonly files: readonly ItemFile[];
  readonly standing: ExampleStanding;
};

type RecipeRequest = {
  readonly files: ItemFiles;
  readonly texts: ItemTexts;
  readonly factsPlace: FactsPlace;
  readonly held: readonly ItemFile[];
};

type MovedRecipe = RecipeRequest & {
  readonly split: SplitRecipe;
  readonly names: readonly string[];
};

const createPlacedExamples = (request: MovedRecipe): readonly PlacedExample[] => {
  const { files, held, names } = request;
  const links = { recipe: files.identity.name, examples: names };
  const unmatched = mapPageToUnmatched({ page: request.texts.page, examples: names });
  return request.split.examples.map(({ facts, name, page }) => {
    const path = createExamplePath({ recipePage: files.page, example: name });
    const exampleFiles = createItemFiles({
      page: path,
      texts: { facts, page: mapExamplePageToLinked({ ...links, page }) },
      factsPlace: "beside-the-page",
    });
    const section = unmatched.examples.includes(name) ? "absent" : "on-the-page";
    return {
      name,
      page: path,
      files: exampleFiles,
      standing: mapExampleToStanding({ files: exampleFiles, section, held }),
    };
  });
};

const mapMovedToRefusal = (
  request: MovedRecipe & { readonly placed: readonly PlacedExample[] },
): ItemFileRefusal | undefined => {
  const { files, names, placed } = request;
  const factsHolder = request.factsPlace === "in-the-page" ? files.page : files.facts;
  const repeated = findRepeated({ names });
  if (repeated !== undefined) {
    return {
      path: factsHolder,
      detail: { kind: "item", fault: { kind: "example-held-twice", example: repeated } },
    };
  }
  const clashing = placed.find(({ standing }) => standing === "clashing");
  if (clashing !== undefined) {
    return {
      path: factsHolder,
      detail: {
        kind: "item",
        fault: { kind: "example-page-differs", example: clashing.name, page: clashing.page },
      },
    };
  }
  const { examples, headings } = mapPageToUnmatched({ page: request.texts.page, examples: names });
  const example = examples.find((name) =>
    placed.some((each) => each.name === name && each.standing === "to-write"),
  );
  const [heading] = headings;
  return example === undefined || heading === undefined
    ? undefined
    : {
        path: files.page,
        detail: { kind: "item", fault: { kind: "example-heading-differs", example, heading } },
      };
};

export const mapRecipeToFiles = (
  request: RecipeRequest,
): Result<readonly ItemFile[], ItemFileRefusal> => {
  const { factsPlace, files, texts } = request;
  const split = mapRecipeToSplit(texts);
  if (split.outcome === "failed") {
    const path = factsPlace === "in-the-page" ? files.page : files.facts;
    return {
      outcome: "failed",
      error: {
        path,
        detail: { kind: "item", fault: { kind: "facts-refused", fields: split.error } },
      },
    };
  }
  const { examples, recipe } = split.value;
  if (examples.length === 0) {
    return { outcome: "ok", value: [] };
  }
  const names = examples.map(({ name }) => name);
  const moved = { ...request, split: split.value, names };
  const placed = createPlacedExamples(moved);
  const refusal = mapMovedToRefusal({ ...moved, placed });
  if (refusal !== undefined) {
    return { outcome: "failed", error: refusal };
  }
  const page = mapRecipePageToLinked({
    recipe: files.identity.name,
    examples: names,
    page: recipe.page,
  });
  return {
    outcome: "ok",
    value: [
      ...placed
        .filter(({ standing }) => standing === "to-write")
        .flatMap((example) => example.files),
      ...createItemFiles({ page: files.page, texts: { ...recipe, page }, factsPlace }),
    ],
  };
};
