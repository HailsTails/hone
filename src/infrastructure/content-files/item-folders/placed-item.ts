import type { Result } from "../../../domain/result.ts";
import { parsedJson } from "../parsed-json.ts";
import type { PlacedItem } from "./item-document.ts";
import { itemFactsOf } from "./item-facts.ts";
import { createAbsentFactsRefusal, type ItemFileRefusal, type ItemFiles } from "./item-identity.ts";
import { mapTextToItemPage } from "./item-text.ts";

export type FactsText =
  | { readonly file: "present"; readonly text: string }
  | { readonly file: "absent" };

export type ProsedItem = { readonly placed: PlacedItem; readonly prose: string };

const createRefusal = (request: ItemFileRefusal): Result<never, ItemFileRefusal> => ({
  outcome: "failed",
  error: request,
});

export const createPlacedItem = (request: {
  readonly files: ItemFiles;
  readonly page: string;
  readonly facts: FactsText;
}): Result<ProsedItem, ItemFileRefusal> => {
  const { files } = request;
  const page = mapTextToItemPage({ text: request.page });
  if (page.outcome === "failed") {
    return createRefusal({ path: files.page, refusal: page.error });
  }
  if (request.facts.file === "absent") {
    return createRefusal({ path: files.page, refusal: createAbsentFactsRefusal({ files }) });
  }
  const document = parsedJson({ text: request.facts.text });
  if (document.outcome === "failed") {
    return createRefusal({ path: files.facts, refusal: `is not JSON: ${document.error}` });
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
