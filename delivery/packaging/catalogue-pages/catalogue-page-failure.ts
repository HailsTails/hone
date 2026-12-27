import type { CatalogueReadFailure } from "../../../src/domain/language-layer/catalogue-failure.ts";
import type { ItemFileRefusal } from "../../../src/infrastructure/content-files/item-folders/item-identity.ts";

export type CatalogueListing = "rules" | "principles" | "cases" | "record kinds";

export type CataloguePageFailure =
  | { readonly kind: "entry-missing"; readonly listing: CatalogueListing; readonly name: string }
  | { readonly kind: "case-owes-nothing"; readonly case: string }
  | { readonly kind: "source-missing"; readonly path: string }
  | {
      readonly kind: "item-file-refused";
      readonly path: string;
      readonly detail: ItemFileRefusal["detail"];
    }
  | { readonly kind: "facts-in-page"; readonly path: string }
  | { readonly kind: "catalogue-unloaded"; readonly failure: CatalogueReadFailure };
