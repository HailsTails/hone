import type { CatalogueReadFailure } from "../report/load-failure.ts";
import type { SymptomUnheld } from "./rule-content.ts";

export type CatalogueUnread =
  | { readonly reason: "absent" }
  | { readonly reason: "unreadable"; readonly failure: CatalogueReadFailure };

export type CatalogueNotRead = {
  readonly kind: "catalogue-not-read";
  readonly path: string;
  readonly reason: CatalogueUnread;
};

export type CatalogueFailure = CatalogueNotRead | SymptomUnheld;
