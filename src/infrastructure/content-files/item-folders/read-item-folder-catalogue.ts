import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { SymptomCatalogueRepository } from "../../../application/ports/symptom-catalogue-repository.ts";
import { mapCheckToAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type {
  CatalogueContent,
  ContentHolding,
  RecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { RuleSetIdentity } from "../../../domain/rule-set/clause-address-types.ts";
import { catalogueContentFromFile } from "../symptom-catalogues/symptom-catalogue-wire.ts";
import {
  catalogueFileOf,
  type HeldBesideItems,
  type PlacedItem,
  type ReadCheckForms,
  readFormsOfCheckItems,
} from "./item-document.ts";
import type { ItemFacts } from "./item-facts.ts";
import { type ItemFiles, mapPathsToItemFiles } from "./item-identity.ts";
import { filesUnder } from "./item-listing.ts";
import { createPlacedItem, type FactsText } from "./placed-item.ts";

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
};

type ItemRead = Result<PlacedItem, VersionTwoLoadFailure>;

const malformed = (request: {
  readonly path: string;
  readonly detail: string;
}): VersionTwoLoadFailure => ({
  kind: "file-malformed",
  path: request.path,
  detail: request.detail,
});

const readText = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
}): Result<string, VersionTwoLoadFailure> => {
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
}): Result<FactsText, VersionTwoLoadFailure> => {
  if (request.files.factsFile === "absent") {
    return { outcome: "ok", value: { file: "absent" } };
  }
  const text = readText(request);
  return text.outcome === "failed"
    ? text
    : { outcome: "ok", value: { file: "present", text: text.value } };
};

const readPlacedItem = (request: ItemFolder & { readonly files: ItemFiles }): ItemRead => {
  const join = (file: string): string => request.path.join({ segments: [request.root, file] });
  const page = readText({ fileText: request.fileText, path: join(request.files.page) });
  if (page.outcome === "failed") {
    return page;
  }
  const facts = readFacts({
    fileText: request.fileText,
    path: join(request.files.facts),
    files: request.files,
  });
  if (facts.outcome === "failed") {
    return facts;
  }
  const prosedItem = createPlacedItem({
    files: request.files,
    page: page.value,
    facts: facts.value,
  });
  if (prosedItem.outcome === "failed") {
    const { error } = prosedItem;
    return {
      outcome: "failed",
      error:
        error.kind === "facts-in-page"
          ? { kind: "item-facts-in-page", path: join(error.path) }
          : malformed({ path: join(error.path), detail: error.refusal }),
    };
  }
  return {
    outcome: "ok",
    value: { ...prosedItem.value.placed, sourceFile: join(request.files.page) },
  };
};

const readPlacedItems = (
  request: ItemFolder & { readonly files: readonly string[] },
): Result<readonly PlacedItem[], VersionTwoLoadFailure> => {
  const paired = mapPathsToItemFiles({ paths: request.files });
  if (paired.outcome === "failed") {
    return {
      outcome: "failed",
      error: malformed({
        path: request.path.join({ segments: [request.root, paired.error.path] }),
        detail: paired.error.refusal,
      }),
    };
  }
  const reads = paired.value.map((files) => readPlacedItem({ ...request, files }));
  const failure = reads.find((each) => each.outcome === "failed");
  return failure?.outcome === "failed"
    ? failure
    : {
        outcome: "ok",
        value: reads.flatMap((each) => (each.outcome === "ok" ? [each.value] : [])),
      };
};

const createSourceKey = (placed: PlacedItem): string =>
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
    recipes: content.recipes.map((recipe) => addSourceFile({ item: recipe, files: recipeFiles })),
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
    return { outcome: "failed", error: malformed({ path: request.root, detail: content.error }) };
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
