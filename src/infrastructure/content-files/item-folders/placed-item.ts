import type { ItemFault } from "../../../domain/language-layer/item-fault.ts";
import type { Result } from "../../../domain/result.ts";
import { mapTextToJson } from "../parsed-json.ts";
import type { PlacedItem } from "./item-document.ts";
import { readItemFacts } from "./item-facts.ts";
import { createFactsFileName, type ItemFileRefusal, type ItemFiles } from "./item-identity.ts";
import { mapTextToItemPage, type PageRefusal } from "./item-text.ts";

export type FactsText =
  | { readonly file: "present"; readonly text: string }
  | { readonly file: "absent" };

export type ProsedItem = { readonly placed: PlacedItem; readonly prose: string };

export type PlacedItemRefusal =
  | ({ readonly kind: "malformed" } & ItemFileRefusal)
  | { readonly kind: "facts-in-page"; readonly path: string };

const createRefusal = (request: ItemFileRefusal): Result<never, PlacedItemRefusal> => ({
  outcome: "failed",
  error: { kind: "malformed", ...request },
});

const createFaultRefusal = (request: {
  readonly path: string;
  readonly fault: ItemFault;
}): Result<never, PlacedItemRefusal> =>
  createRefusal({ path: request.path, detail: { kind: "item", fault: request.fault } });

const mapPageRefusalToPlacedItemRefusal = (request: {
  readonly files: ItemFiles;
  readonly refusal: PageRefusal;
}): Result<never, PlacedItemRefusal> => {
  const { files, refusal } = request;
  if (refusal.kind !== "facts-in-page") {
    return createFaultRefusal({ path: files.page, fault: refusal });
  }
  return files.factsFile === "absent"
    ? { outcome: "failed", error: { kind: "facts-in-page", path: files.page } }
    : createFaultRefusal({
        path: files.page,
        fault: { kind: "facts-in-both-files", facts: createFactsFileName({ files }) },
      });
};

export const createPlacedItem = (request: {
  readonly files: ItemFiles;
  readonly page: string;
  readonly facts: FactsText;
}): Result<ProsedItem, PlacedItemRefusal> => {
  const { files } = request;
  const page = mapTextToItemPage({ text: request.page });
  if (page.outcome === "failed") {
    return mapPageRefusalToPlacedItemRefusal({ files, refusal: page.error });
  }
  if (request.facts.file === "absent") {
    return createFaultRefusal({
      path: files.page,
      fault: { kind: "facts-file-missing", facts: createFactsFileName({ files }) },
    });
  }
  const document = mapTextToJson({ text: request.facts.text });
  if (document.outcome === "failed") {
    return createRefusal({ path: files.facts, detail: document.error });
  }
  const facts = readItemFacts({ place: files.identity, facts: document.value });
  return facts.outcome === "failed"
    ? createFaultRefusal({
        path: files.facts,
        fault: { kind: "facts-refused", fields: facts.error },
      })
    : {
        outcome: "ok",
        value: {
          placed: {
            name: files.identity.name,
            title: page.value.title,
            item: facts.value,
          },
          prose: page.value.prose,
        },
      };
};
