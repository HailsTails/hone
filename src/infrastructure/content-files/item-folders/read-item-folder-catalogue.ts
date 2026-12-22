import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { SymptomCatalogueRepository } from "../../../application/ports/symptom-catalogue-repository.ts";
import { mapCheckToAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type {
  CatalogueContent,
  ContentHolding,
  Recipe,
  RecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { RuleSetIdentity } from "../../../domain/rule-set/clause-address-types.ts";
import { catalogueContentFromFile } from "../symptom-catalogues/symptom-catalogue-wire.ts";
import type { MapRecipeToSplit } from "./found-item.ts";
import {
  catalogueFileOf,
  type HeldBesideItems,
  type PlacedItem,
  type ReadCheckForms,
  readFormsOfCheckItems,
} from "./item-document.ts";
import type { ItemFacts } from "./item-facts.ts";
import { readFolderItems } from "./read-folder-items.ts";

export type BesideItemFolder = Omit<HeldBesideItems, "checkForms"> & {
  readonly readCheckForms: ReadCheckForms;
};

type ItemFolder = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: Pick<PathPort, "join">;
  readonly root: AbsolutePath;
  readonly ruleSet: RuleSetIdentity;
  readonly beside: BesideItemFolder;
  readonly inheritedRecordKinds: readonly RecordKind[];
  readonly mapRecipeToSplit: MapRecipeToSplit;
};

const createSourceKey = (placed: Pick<PlacedItem, "name" | "within">): string =>
  placed.within === undefined
    ? placed.name
    : mapCheckToAddressText({ check: { name: placed.name, symptom: { name: placed.within } } });

const mapItemsToSourceFiles = (request: {
  readonly items: readonly PlacedItem[];
  readonly kind: Exclude<ItemFacts["kind"], "record-kind">;
}): ReadonlyMap<string, string> =>
  new Map(
    request.items
      .filter((placed) => placed.item.kind === request.kind)
      .flatMap((placed) =>
        placed.sourceFile === undefined
          ? []
          : [[createSourceKey(placed), placed.sourceFile] as const],
      ),
  );

const addSourceFile = <Item extends { readonly name: string }>(request: {
  readonly item: Item;
  readonly files: ReadonlyMap<string, string>;
}): Item => {
  const sourceFile = request.files.get(request.item.name);
  return sourceFile === undefined ? request.item : { ...request.item, sourceFile };
};

const addExamplePages = (request: {
  readonly recipe: Recipe;
  readonly files: ReadonlyMap<string, string>;
}): Recipe => {
  const { files, recipe } = request;
  return recipe.examples === undefined
    ? recipe
    : {
        ...recipe,
        examples: recipe.examples.map((example) => ({
          ...example,
          page:
            files.get(createSourceKey({ name: example.name, within: recipe.name })) ?? example.page,
        })),
      };
};

const addSourceFiles = (request: {
  readonly content: CatalogueContent;
  readonly items: readonly PlacedItem[];
}): CatalogueContent => {
  const { content, items } = request;
  const principleFiles = mapItemsToSourceFiles({ items, kind: "principle" });
  const ruleFiles = mapItemsToSourceFiles({ items, kind: "rule" });
  const caseFiles = mapItemsToSourceFiles({ items, kind: "case" });
  const symptomFiles = mapItemsToSourceFiles({ items, kind: "symptom" });
  const recipeFiles = mapItemsToSourceFiles({ items, kind: "recipe" });
  const exampleFiles = mapItemsToSourceFiles({ items, kind: "example" });
  const checkFiles = mapItemsToSourceFiles({ items, kind: "check" });
  return {
    ...content,
    principles: content.principles.map((principle) =>
      addSourceFile({ item: principle, files: principleFiles }),
    ),
    rules: content.rules.map((rule) => addSourceFile({ item: rule, files: ruleFiles })),
    cases: content.cases.map((owing) => addSourceFile({ item: owing, files: caseFiles })),
    symptoms: content.symptoms.map((symptom) =>
      addSourceFile({ item: symptom, files: symptomFiles }),
    ),
    recipes: content.recipes.map((recipe) =>
      addSourceFile({
        item: addExamplePages({ recipe, files: exampleFiles }),
        files: recipeFiles,
      }),
    ),
    checks: content.checks.map((check) => ({
      ...check,
      page: checkFiles.get(mapCheckToAddressText({ check })) ?? check.page,
    })),
  };
};

const readCatalogueHolding = (request: {
  readonly root: AbsolutePath;
  readonly ruleSet: RuleSetIdentity;
  readonly beside: BesideItemFolder;
  readonly inheritedRecordKinds: readonly RecordKind[];
  readonly items: readonly PlacedItem[];
}): Result<ContentHolding, VersionTwoLoadFailure> => {
  const checkForms = readFormsOfCheckItems({
    items: request.items,
    readCheckForms: request.beside.readCheckForms,
  });
  if (checkForms.outcome === "failed") {
    return checkForms;
  }
  const file = catalogueFileOf({
    items: request.items,
    beside: { ...request.beside, checkForms: checkForms.value },
  });
  const content =
    file.outcome === "failed"
      ? file
      : catalogueContentFromFile({
          file: file.value,
          ruleSet: request.ruleSet,
          inheritedRecordKinds: request.inheritedRecordKinds,
        });
  if (content.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-malformed", path: request.root, detail: content.error },
    };
  }
  return {
    outcome: "ok",
    value: {
      held: "catalogue",
      content: addSourceFiles({ ...request, content: content.value }),
    },
  };
};

const readItemFolderCatalogue = (
  request: ItemFolder,
): Result<ContentHolding, VersionTwoLoadFailure> => {
  const items = readFolderItems({ ...request, within: [], holder: "catalogue" });
  if (items.outcome === "failed") {
    return items;
  }
  return items.value.length === 0
    ? { outcome: "ok", value: { held: "none" } }
    : readCatalogueHolding({ ...request, items: items.value });
};

export const createItemFolderCatalogueRepository = (
  options: ItemFolder,
): SymptomCatalogueRepository => ({
  read: () => readItemFolderCatalogue(options),
});
