import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type {
  AnsweredForm,
  Recipe,
  RecipeExample,
} from "../../../src/domain/language-layer/symptom-catalogue.ts";
import type { ParserText } from "../../../src/domain/report/parser-text.ts";
import { mapPageToBlocks, type PageBlocks } from "./page-blocks.ts";

export type LocatedExample = { readonly recipe: string; readonly example: string };

export type ReadExamplePage = LocatedExample &
  PageBlocks & { readonly kind: "read"; readonly answers: readonly AnsweredForm[] };

export type ExamplePage =
  | ReadExamplePage
  | (LocatedExample & { readonly kind: "unreadable"; readonly detail: ParserText<"node"> });

const readExamplePage = (request: {
  readonly fileText: Pick<FileTextPort, "read">;
  readonly recipe: string;
  readonly example: RecipeExample;
}): ExamplePage => {
  const { answers, name, page } = request.example;
  const located: LocatedExample = { recipe: request.recipe, example: name };
  const text = request.fileText.read({ path: page });
  return text.outcome === "failed"
    ? { kind: "unreadable", ...located, detail: text.error.detail }
    : { kind: "read", ...located, answers, ...mapPageToBlocks({ text: text.value }) };
};

export const readExamplePages = (request: {
  readonly fileText: Pick<FileTextPort, "read">;
  readonly recipes: readonly Pick<Recipe, "name" | "examples">[];
}): readonly ExamplePage[] =>
  request.recipes.flatMap((recipe) =>
    (recipe.examples ?? []).map((example) =>
      readExamplePage({ fileText: request.fileText, recipe: recipe.name, example }),
    ),
  );
