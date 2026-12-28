import type { CatalogueAdditions } from "../../../application/ports/catalogue-additions.ts";
import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { SymptomCatalogueRepository } from "../../../application/ports/symptom-catalogue-repository.ts";
import type { CatalogueReadFailure } from "../../../domain/language-layer/catalogue-failure.ts";
import { mapCheckToAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type {
  CatalogueContent,
  ContentHolding,
  Pointed,
  Recipe,
  RecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { ItemDetail } from "../../../domain/report/malformed-detail.ts";
import type { ParserText } from "../../../domain/report/parser-text.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { RuleSetIdentity } from "../../../domain/rule-set/rule-set-identity-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { mapCatalogueFileToContent } from "../symptom-catalogues/symptom-catalogue-wire.ts";
import { mapTextsToFoundItems, type FoundItem, type MapRecipeToSplit } from "./found-item.ts";
import {
  createCatalogueFile,
  type PlacedItem,
  type ReadCheckForms,
  readFormsOfCheckItems,
} from "./item-document.ts";
import type { ItemFacts } from "./item-facts.ts";
import { type ItemFiles, mapPathsToItemFiles } from "./item-identity.ts";
import { filesUnder } from "./item-listing.ts";
import { createPlacedItem, type FactsText, type PlacedItemRefusal } from "./placed-item.ts";

export type BesideItemFolder = CatalogueAdditions & {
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

type ItemsRead = Result<readonly PlacedItem[], CatalogueReadFailure>;

const createItemMalformed = (request: {
  readonly path: string;
  readonly detail: ParserText<"json"> | ItemDetail;
}): CatalogueReadFailure => ({
  kind: "file-malformed",
  path: request.path,
  detail: request.detail,
});

const readText = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
}): Result<string, CatalogueReadFailure> => {
  const text = request.fileText.read({ path: request.path });
  return text.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-unreadable", path: request.path, detail: text.error.detail },
      }
    : text;
};

const readFacts = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
  readonly files: ItemFiles;
}): Result<FactsText, CatalogueReadFailure> => {
  if (request.files.factsFile === "absent") {
    return { outcome: "ok", value: { file: "absent" } };
  }
  const text = readText(request);
  return text.outcome === "failed"
    ? text
    : { outcome: "ok", value: { file: "present", text: text.value } };
};

type JoinItemPath = (file: string) => string;

const mapRefusalToFailure = (request: {
  readonly refusal: PlacedItemRefusal;
  readonly join: JoinItemPath;
}): CatalogueReadFailure => {
  const { join, refusal } = request;
  return refusal.kind === "facts-in-page"
    ? { kind: "item-facts-in-page", path: join(refusal.path) }
    : createItemMalformed({ path: join(refusal.path), detail: refusal.detail });
};

const mapFoundItemToPlacedItem = (request: {
  readonly found: FoundItem;
  readonly join: JoinItemPath;
}): Result<PlacedItem, CatalogueReadFailure> => {
  const { found, join } = request;
  const prosedItem = createPlacedItem(found);
  return prosedItem.outcome === "failed"
    ? { outcome: "failed", error: mapRefusalToFailure({ refusal: prosedItem.error, join }) }
    : { outcome: "ok", value: { ...prosedItem.value.placed, sourceFile: join(found.source) } };
};

const readFileItems = (request: ItemFolder & { readonly files: ItemFiles }): ItemsRead => {
  const { fileText, files } = request;
  const join = (file: string): string => request.path.join({ segments: [request.root, file] });
  const page = readText({ fileText, path: join(files.page) });
  if (page.outcome === "failed") {
    return page;
  }
  const facts = readFacts({ fileText, path: join(files.facts), files });
  if (facts.outcome === "failed") {
    return facts;
  }
  const found = mapTextsToFoundItems({
    files,
    page: page.value,
    facts: facts.value,
    mapRecipeToSplit: request.mapRecipeToSplit,
  });
  return found.outcome === "failed"
    ? {
        outcome: "failed",
        error: createItemMalformed({ path: join(found.error.path), detail: found.error.detail }),
      }
    : everyOk({
        entries: found.value,
        resolve: (each) => mapFoundItemToPlacedItem({ found: each, join }),
      });
};

const readPlacedItems = (
  request: ItemFolder & { readonly files: readonly string[] },
): ItemsRead => {
  const paired = mapPathsToItemFiles({ paths: request.files });
  if (paired.outcome === "failed") {
    return {
      outcome: "failed",
      error: createItemMalformed({
        path: request.path.join({ segments: [request.root, paired.error.path] }),
        detail: paired.error.detail,
      }),
    };
  }
  const reads = everyOk({
    entries: paired.value,
    resolve: (files) => readFileItems({ ...request, files }),
  });
  return reads.outcome === "failed" ? reads : { outcome: "ok", value: reads.value.flat() };
};

const createHeldWithinKey = (request: { readonly name: string; readonly within: string }): string =>
  mapCheckToAddressText({ check: { name: request.name, symptom: { name: request.within } } });

const createSourceKey = (request: { readonly placed: PlacedItem }): string => {
  const { placed } = request;
  return placed.item.kind === "check" || placed.item.kind === "example"
    ? createHeldWithinKey({ name: placed.name, within: placed.item.within })
    : placed.name;
};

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
          : [[createSourceKey({ placed }), placed.sourceFile] as const],
      ),
  );

const addSourceFile = <Item extends { readonly name: string }>(request: {
  readonly item: Item;
  readonly files: ReadonlyMap<string, string>;
}): Item => {
  const sourceFile = request.files.get(request.item.name);
  return sourceFile === undefined ? request.item : { ...request.item, sourceFile };
};

const addPointedSourceFile = (request: {
  readonly pointed: Pointed;
  readonly ruleFiles: ReadonlyMap<string, string>;
  readonly principleFiles: ReadonlyMap<string, string>;
}): Pointed => {
  const { pointed } = request;
  return pointed.kind === "rule"
    ? { ...pointed, rule: addSourceFile({ item: pointed.rule, files: request.ruleFiles }) }
    : {
        ...pointed,
        principle: addSourceFile({ item: pointed.principle, files: request.principleFiles }),
      };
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
            files.get(createHeldWithinKey({ name: example.name, within: recipe.name })) ??
            example.page,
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
      addSourceFile({
        item: {
          ...symptom,
          mayIndicate: symptom.mayIndicate.map((indication) => ({
            ...indication,
            points: indication.points.map((pointed) =>
              addPointedSourceFile({ pointed, ruleFiles, principleFiles }),
            ),
          })),
        },
        files: symptomFiles,
      }),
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
}): Result<ContentHolding, CatalogueReadFailure> => {
  const checkForms = readFormsOfCheckItems({
    items: request.items,
    readCheckForms: request.beside.readCheckForms,
  });
  if (checkForms.outcome === "failed") {
    return checkForms;
  }
  const file = createCatalogueFile({
    items: request.items,
    beside: { ...request.beside, checkForms: checkForms.value },
  });
  if (file.outcome === "failed") {
    return {
      outcome: "failed",
      error: createItemMalformed({
        path: request.root,
        detail: { kind: "item", fault: file.error },
      }),
    };
  }
  const content = mapCatalogueFileToContent({
    file: file.value,
    ruleSet: request.ruleSet,
    inheritedRecordKinds: request.inheritedRecordKinds,
    additions: request.beside,
  });
  if (content.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: request.root,
        detail: { kind: "catalogue", faults: content.error },
      },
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
): Result<ContentHolding, CatalogueReadFailure> => {
  const files = filesUnder(request);
  if (files.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: files.error.path, detail: files.error.detail },
    };
  }
  const items = readPlacedItems({ ...request, files: files.value });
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
