import type { FileReadFailure } from "../content-files/content-file-failure.ts";
import type { RuleSetLayoutFailure } from "../rule-set/rule-sets-failure.ts";
import type { SymptomUnheld } from "./rule-content.ts";

export type CatalogueReadFailure = FileReadFailure | RuleSetLayoutFailure;

export type CatalogueUnread =
  | { readonly reason: "absent" }
  | { readonly reason: "unreadable"; readonly failure: CatalogueReadFailure };

export type CatalogueNotRead = {
  readonly kind: "catalogue-not-read";
  readonly path: string;
  readonly reason: CatalogueUnread;
};

export type CatalogueFailure = CatalogueNotRead | SymptomUnheld;
