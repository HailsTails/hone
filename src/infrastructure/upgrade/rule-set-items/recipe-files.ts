import type { Result } from "../../../domain/result.ts";
import {
  createFactsPath,
  type ItemFileRefusal,
  type ItemFiles,
  PAGE_EXTENSION,
} from "../../content-files/item-folders/item-identity.ts";
import type { ItemTexts } from "../../content-files/item-folders/item-text.ts";
import { mapExamplePageToLinked, mapRecipePageToLinked } from "./moved-links.ts";
import { mapRecipeToSplit } from "./split-recipe.ts";

export type ItemFile = { readonly path: string; readonly text: string };

export const createItemFiles = (request: {
  readonly page: string;
  readonly texts: ItemTexts;
}): readonly ItemFile[] => [
  { path: request.page, text: request.texts.page },
  { path: createFactsPath({ page: request.page }), text: request.texts.facts },
];

const createExamplePath = (request: {
  readonly recipePage: string;
  readonly example: string;
}): string =>
  `${request.recipePage.slice(0, -PAGE_EXTENSION.length)}/${request.example}${PAGE_EXTENSION}`;

const findRepeated = (request: { readonly names: readonly string[] }): string | undefined =>
  request.names.find((name, at) => request.names.indexOf(name) !== at);

export const mapRecipeToFiles = (request: {
  readonly files: ItemFiles;
  readonly texts: ItemTexts;
  readonly pages: readonly string[];
}): Result<readonly ItemFile[], ItemFileRefusal> => {
  const { files, pages, texts } = request;
  const split = mapRecipeToSplit(texts);
  if (split.outcome === "failed") {
    return { outcome: "failed", error: { path: files.facts, refusal: split.error } };
  }
  const { examples, recipe } = split.value;
  if (examples.length === 0) {
    return { outcome: "ok", value: [] };
  }
  const names = examples.map(({ name }) => name);
  const repeated = findRepeated({ names });
  if (repeated !== undefined) {
    return {
      outcome: "failed",
      error: { path: files.facts, refusal: `holds the example ${repeated} twice` },
    };
  }
  const placed = examples.map((example) => ({
    example,
    page: createExamplePath({ recipePage: files.page, example: example.name }),
  }));
  const taken = placed.find(({ page }) => pages.includes(page));
  if (taken !== undefined) {
    return {
      outcome: "failed",
      error: {
        path: files.facts,
        refusal: `holds the example ${taken.example.name}, which ${taken.page} already holds`,
      },
    };
  }
  const links = { recipe: files.identity.name, examples: names };
  return {
    outcome: "ok",
    value: [
      ...placed.flatMap(({ example, page }) =>
        createItemFiles({
          page,
          texts: {
            facts: example.facts,
            page: mapExamplePageToLinked({ ...links, page: example.page }),
          },
        }),
      ),
      ...createItemFiles({
        page: files.page,
        texts: { ...recipe, page: mapRecipePageToLinked({ ...links, page: recipe.page }) },
      }),
    ],
  };
};
