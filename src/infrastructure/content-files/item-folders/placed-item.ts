import type { Result } from "../../../domain/result.ts";
import { mapTextToJson } from "../parsed-json.ts";
import type { PlacedItem } from "./item-document.ts";
import { itemFactsOf } from "./item-facts.ts";
import {
  createAbsentFactsRefusal,
  createFactsFileName,
  type ItemFileRefusal,
  type ItemFiles,
} from "./item-identity.ts";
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

const mapPageRefusalToPlacedItemRefusal = (request: {
  readonly files: ItemFiles;
  readonly refusal: PageRefusal;
}): Result<never, PlacedItemRefusal> => {
  const { files, refusal } = request;
  if (refusal.kind === "malformed") {
    return createRefusal({ path: files.page, refusal: refusal.detail });
  }
  return files.factsFile === "absent"
    ? { outcome: "failed", error: { kind: "facts-in-page", path: files.page } }
    : createRefusal({
        path: files.page,
        refusal: `holds a fenced json block, and its facts sit in ${createFactsFileName({ files })} beside it`,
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
    return createRefusal({ path: files.page, refusal: createAbsentFactsRefusal({ files }) });
  }
  const document = mapTextToJson({ text: request.facts.text });
  if (document.outcome === "failed") {
    return createRefusal({ path: files.facts, refusal: `is not JSON: ${document.error.text}` });
  }
  const facts = itemFactsOf({ kind: files.identity.kind, facts: document.value });
  return facts.outcome === "failed"
    ? createRefusal({ path: files.facts, refusal: facts.error })
    : {
        outcome: "ok",
        value: {
          placed: {
            name: files.identity.name,
            within: files.identity.within,
            title: page.value.title,
            item: facts.value,
          },
          prose: page.value.prose,
        },
      };
};
